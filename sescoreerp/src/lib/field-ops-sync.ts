// Sync runner for the field-ops queue. Each kind has its own handler.
import { supabase } from "@/integrations/supabase/client";
import { listOps, removeOp, updateOp, type QueuedOp, type QueuedPhoto } from "./field-ops-queue";

export type SnagPayload = {
  project_id: string;
  title: string;
  description: string | null;
  severity: "low" | "medium" | "high";
  assigned_to: string | null;
};

export type IndentPayload = {
  project_id: string | null;
  notes: string | null;
  raised_by: string | null;
  lines: { description: string; qty: number; uom: string | null; target_rate: number | null }[];
};

export type RaMeasurePayload = {
  ra_bill_id: string;
  entries: { line_id: string; this_qty: number; rate: number; previous_qty: number }[];
};

export type RaApprovePayload = {
  ra_bill_id: string;
  decision: "approved" | "rejected";
  expected_status: string;
};

export type RfiPayload = {
  project_id: string;
  subject: string;
  body: string | null;
  priority: "low" | "medium" | "high";
  raised_by: string | null;
};

async function uploadPhoto(folder: string, p: QueuedPhoto): Promise<string> {
  const safe = (p.name || "photo.jpg").replace(/[^a-zA-Z0-9.\-]+/g, "_");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
  const { error } = await supabase.storage.from("documents").upload(path, p.blob, { upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from("documents").getPublicUrl(path);
  return data.publicUrl ?? path;
}

async function syncSnag(op: QueuedOp<SnagPayload>) {
  const photo = op.photos?.[0];
  let photo_url: string | null = null;
  let lat: number | null = null;
  let lng: number | null = null;
  if (photo) {
    photo_url = await uploadPhoto(`snags/${op.payload.project_id}`, photo);
    lat = photo.lat; lng = photo.lng;
  }
  const { error } = await supabase.from("snags").insert({
    project_id: op.payload.project_id,
    title: op.payload.title,
    description: op.payload.description,
    severity: op.payload.severity,
    assigned_to: op.payload.assigned_to,
    photo_url,
    location_lat: lat,
    location_lng: lng,
  });
  if (error) throw error;
}

async function syncIndent(op: QueuedOp<IndentPayload>) {
  const indent_no = `MOB-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${op.local_id.slice(0, 6).toUpperCase()}`;
  const { data: ind, error } = await supabase.from("purchase_indents").insert({
    indent_no,
    project_id: op.payload.project_id,
    notes: op.payload.notes,
    raised_by: op.payload.raised_by,
    status: "pending",
  }).select("id").single();
  if (error) throw error;
  if (op.payload.lines.length) {
    const { error: lerr } = await supabase.from("purchase_indent_lines").insert(
      op.payload.lines.map((l) => ({
        indent_id: ind.id,
        description: l.description,
        qty: l.qty,
        uom: l.uom,
        target_rate: l.target_rate,
      })),
    );
    if (lerr) throw lerr;
  }
}

async function syncRaMeasure(op: QueuedOp<RaMeasurePayload>) {
  for (const e of op.payload.entries) {
    const cumulative_qty = (e.previous_qty || 0) + (e.this_qty || 0);
    const amount = +(cumulative_qty * (e.rate || 0)).toFixed(2);
    const { error } = await supabase.from("ra_bill_lines").update({
      this_qty: e.this_qty,
      cumulative_qty,
      amount,
    }).eq("id", e.line_id);
    if (error) throw error;
  }
}

async function syncRaApprove(op: QueuedOp<RaApprovePayload>) {
  // Only update if server status still matches what the user saw — last-write protection
  const { data: cur } = await supabase.from("ra_bills").select("status").eq("id", op.payload.ra_bill_id).single();
  if (cur && cur.status !== op.payload.expected_status) {
    throw new Error(`Bill is now '${cur.status}' — refresh and re-approve`);
  }
  const newStatus = op.payload.decision === "approved" ? "approved" : "rejected";
  const { error } = await supabase.from("ra_bills").update({ status: newStatus }).eq("id", op.payload.ra_bill_id);
  if (error) throw error;
}

async function syncRfi(op: QueuedOp<RfiPayload>) {
  const attachments: string[] = [];
  let lat: number | null = null;
  let lng: number | null = null;
  for (const p of op.photos ?? []) {
    const url = await uploadPhoto(`rfis/${op.payload.project_id}`, p);
    attachments.push(url);
    if (lat == null && p.lat != null) { lat = p.lat; lng = p.lng; }
  }
  const { error } = await supabase.from("rfis").insert({
    project_id: op.payload.project_id,
    subject: op.payload.subject,
    body: op.payload.body,
    priority: op.payload.priority,
    raised_by: op.payload.raised_by,
    attachments,
    location_lat: lat,
    location_lng: lng,
  });
  if (error) throw error;
}

export type FieldSyncResult =
  | { local_id: string; status: "synced" }
  | { local_id: string; status: "error"; error: string };

export async function syncOneFieldOp(op: QueuedOp): Promise<FieldSyncResult> {
  try {
    switch (op.kind) {
      case "snag": await syncSnag(op as QueuedOp<SnagPayload>); break;
      case "indent": await syncIndent(op as QueuedOp<IndentPayload>); break;
      case "ra_measure": await syncRaMeasure(op as QueuedOp<RaMeasurePayload>); break;
      case "ra_approve": await syncRaApprove(op as QueuedOp<RaApprovePayload>); break;
      case "rfi": await syncRfi(op as QueuedOp<RfiPayload>); break;
    }
    await removeOp(op.local_id);
    return { local_id: op.local_id, status: "synced" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    await updateOp({ ...op, attempts: op.attempts + 1, last_error: msg });
    return { local_id: op.local_id, status: "error", error: msg };
  }
}

export async function syncAllFieldOps(): Promise<FieldSyncResult[]> {
  const ops = await listOps();
  const out: FieldSyncResult[] = [];
  for (const op of ops) out.push(await syncOneFieldOp(op));
  return out;
}
