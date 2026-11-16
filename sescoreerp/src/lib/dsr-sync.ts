import { supabase } from "@/integrations/supabase/client";
import { listPending, removePending, updatePending, type PendingReport } from "./offline-dsr";

export type ConflictResolution = "keep_server" | "replace" | "merge_photos";

export type SyncOutcome =
  | { local_id: string; status: "synced" }
  | { local_id: string; status: "conflict"; serverRow: any; pending: PendingReport }
  | { local_id: string; status: "error"; error: string };

async function uploadPhotos(projectId: string, pending: PendingReport): Promise<{ paths: string[]; photos: any[] }> {
  const photos: any[] = [];
  const paths: string[] = [];
  for (const p of pending.photos) {
    const safe = (p.name || "photo.jpg").replace(/[^a-zA-Z0-9.\-]+/g, "_");
    const path = `dsr/${projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
    const { error } = await supabase.storage.from("documents").upload(path, p.blob, { upsert: false });
    if (error) throw error;
    paths.push(path);
    photos.push({ path, lat: p.lat, lng: p.lng, accuracy: p.accuracy, captured_at: p.captured_at });
  }
  return { paths, photos };
}

function buildPayload(pending: PendingReport, photos: any[], paths: string[], userId: string | null) {
  return {
    project_id: pending.project_id,
    report_date: pending.report_date,
    weather: pending.weather ?? null,
    manpower: pending.manpower ?? {},
    work_done: pending.work_done ?? null,
    issues: pending.issues ?? null,
    next_day_plan: pending.next_day_plan ?? null,
    status: pending.status ?? "submitted",
    submitted_by: pending.submitted_by ?? userId,
    photos,
    photo_paths: paths,
  };
}

/** Try to sync a single pending report. Returns the outcome. */
export async function syncOne(pending: PendingReport): Promise<SyncOutcome> {
  try {
    const { data: { user } } = await supabase.auth.getUser();

    // Pre-flight: check for existing report on same (project_id, report_date)
    const { data: existing } = await supabase
      .from("daily_site_reports")
      .select("id, updated_at, photos, photo_paths, status")
      .eq("project_id", pending.project_id)
      .eq("report_date", pending.report_date)
      .maybeSingle();

    if (existing) {
      // Conflict — server already has a report for this date. Caller must resolve.
      return { local_id: pending.local_id, status: "conflict", serverRow: existing, pending };
    }

    const { paths, photos } = await uploadPhotos(pending.project_id, pending);
    const payload = buildPayload(pending, photos, paths, user?.id ?? null);
    const { error } = await supabase.from("daily_site_reports").insert(payload);
    if (error) throw error;

    await removePending(pending.local_id);
    return { local_id: pending.local_id, status: "synced" };
  } catch (e: any) {
    const msg = e?.message ?? "Sync failed";
    await updatePending({ ...pending, last_error: msg });
    return { local_id: pending.local_id, status: "error", error: msg };
  }
}

/** Resolve a conflict and complete the sync. */
export async function resolveConflict(
  pending: PendingReport,
  serverRow: { id: string; photos?: any[]; photo_paths?: string[] },
  resolution: ConflictResolution,
): Promise<SyncOutcome> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (resolution === "keep_server") {
      await removePending(pending.local_id);
      return { local_id: pending.local_id, status: "synced" };
    }

    const { paths, photos } = await uploadPhotos(pending.project_id, pending);

    if (resolution === "replace") {
      const payload = buildPayload(pending, photos, paths, user?.id ?? null);
      const { error } = await supabase.from("daily_site_reports").update(payload).eq("id", serverRow.id);
      if (error) throw error;
    } else {
      // merge_photos: append local photos to server's existing report, keep server's text fields.
      const mergedPhotos = [...(serverRow.photos ?? []), ...photos];
      const mergedPaths = [...(serverRow.photo_paths ?? []), ...paths];
      const { error } = await supabase
        .from("daily_site_reports")
        .update({ photos: mergedPhotos, photo_paths: mergedPaths })
        .eq("id", serverRow.id);
      if (error) throw error;
    }

    await removePending(pending.local_id);
    return { local_id: pending.local_id, status: "synced" };
  } catch (e: any) {
    const msg = e?.message ?? "Resolve failed";
    await updatePending({ ...pending, last_error: msg });
    return { local_id: pending.local_id, status: "error", error: msg };
  }
}

/** Sync all pending reports for a project. Returns outcomes; conflicts must be resolved by caller. */
export async function syncAll(projectId: string): Promise<SyncOutcome[]> {
  const items = await listPending(projectId);
  const out: SyncOutcome[] = [];
  for (const it of items) {
    out.push(await syncOne(it));
  }
  return out;
}
