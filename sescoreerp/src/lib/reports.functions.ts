import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logAppAction } from "@/lib/rbac-server";
import * as XLSX from "xlsx";

type ColumnDef = { key: string; label: string; format?: "money" | "date" | "text" };

// Whitelist of allowed sources so callers can't pull arbitrary tables.
const REPORT_ALLOWED_SOURCES = new Set([
  "gst_invoices",
  "vendor_invoices",
  "purchase_orders",
  "payroll_lines",
  "ra_bills",
  "sc_ra_bills",
  "grns",
  "leave_requests",
  "employees",
]);

// Fetch source rows through the *caller's* Supabase client so RLS scopes
// the data to the caller's company. Never use supabaseAdmin here — that
// would expose every tenant's rows in scheduled/on-demand reports.
async function fetchSourceRows(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: any,
  source: string,
  filters: Record<string, unknown>,
) {
  if (!REPORT_ALLOWED_SOURCES.has(source)) throw new Error(`Source ${source} not allowed`);

  let q: any = sb.from(source as any).select("*").limit(5000);
  for (const [k, v] of Object.entries(filters || {})) {
    if (v == null || v === "") continue;
    if (k.endsWith("_from")) q = q.gte(k.replace(/_from$/, ""), v as string);
    else if (k.endsWith("_to")) q = q.lte(k.replace(/_to$/, ""), v as string);
    else q = q.eq(k, v as never);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data as any[]) ?? [];
}

function rowsToSheet(rows: any[], cols: ColumnDef[]): XLSX.WorkSheet {
  const header = cols.map((c) => c.label);
  const body = rows.map((r) =>
    cols.map((c) => {
      const v = r?.[c.key];
      if (v == null) return "";
      if (c.format === "money") return Number(v);
      return v;
    }),
  );
  return XLSX.utils.aoa_to_sheet([header, ...body]);
}

async function buildArtifact(
  defCode: string,
  format: "xlsx" | "csv",
  cols: ColumnDef[],
  rows: any[],
): Promise<{ bytes: Uint8Array; mime: string; ext: string }> {
  const ws = rowsToSheet(rows, cols);
  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return { bytes: new TextEncoder().encode(csv), mime: "text/csv", ext: "csv" };
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, defCode.slice(0, 28));
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return {
    bytes: new Uint8Array(buf),
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: "xlsx",
  };
}

/** Run a saved report definition on demand and return a signed download URL. */
export const runReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { definitionId: string; format?: "xlsx" | "csv"; filters?: Record<string, unknown> }) =>
    z
      .object({
        definitionId: z.string().uuid(),
        format: z.enum(["xlsx", "csv"]).optional(),
        filters: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: def, error: defErr } = await supabase
      .from("report_definitions")
      .select("id, code, name, source, columns, default_filters, default_format")
      .eq("id", data.definitionId)
      .maybeSingle();
    if (defErr) throw new Error(defErr.message);
    if (!def) throw new Response("Report not found or not accessible", { status: 404 });

    const fmt = (data.format ?? (def.default_format === "csv" ? "csv" : "xlsx")) as "xlsx" | "csv";
    const filters = { ...(def.default_filters as Record<string, unknown>), ...(data.filters ?? {}) };

    const { data: run, error: runErr } = await supabase
      .from("report_runs")
      .insert({
        definition_id: def.id,
        status: "running",
        format: fmt,
        filters: filters as never,
        generated_by: userId,
        started_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (runErr) throw new Error(runErr.message);

    try {
      const rows = await fetchSourceRows(supabase, def.source as string, filters);
      const cols = (def.columns as ColumnDef[]) ?? [];
      const { bytes, mime, ext } = await buildArtifact(def.code as string, fmt, cols, rows);

      const path = `${def.code}/${new Date().toISOString().slice(0, 10)}/${run.id}.${ext}`;
      const { error: upErr } = await supabaseAdmin.storage
        .from("reports")
        .upload(path, bytes, { contentType: mime, upsert: true });
      if (upErr) throw new Error(upErr.message);

      const { data: signed, error: signErr } = await supabaseAdmin.storage
        .from("reports")
        .createSignedUrl(path, 60 * 60 * 24);
      if (signErr) throw new Error(signErr.message);

      await supabase
        .from("report_runs")
        .update({
          status: "success",
          row_count: rows.length,
          artifact_bucket: "reports",
          artifact_path: path,
          artifact_url: signed.signedUrl,
          finished_at: new Date().toISOString(),
        })
        .eq("id", run.id);

      await logAppAction(supabase, {
        action: "report.run",
        entityType: "report_definitions",
        entityId: def.id as string,
        details: { code: def.code, format: fmt, rows: rows.length },
      });

      return { runId: run.id as string, url: signed.signedUrl, rows: rows.length };
    } catch (e: any) {
      await supabase
        .from("report_runs")
        .update({ status: "failed", error: e?.message ?? String(e), finished_at: new Date().toISOString() })
        .eq("id", run.id);
      throw e;
    }
  });

/** Create a recurring schedule for a report. */
export const createReportSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      definitionId: string;
      name: string;
      cron: string;
      format?: "xlsx" | "csv";
      filters?: Record<string, unknown>;
      recipientEmails?: string[];
    }) =>
      z
        .object({
          definitionId: z.string().uuid(),
          name: z.string().min(1).max(120),
          cron: z.string().min(1).max(64),
          format: z.enum(["xlsx", "csv"]).optional(),
          filters: z.record(z.string(), z.unknown()).optional(),
          recipientEmails: z.array(z.string().email()).optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("report_schedules")
      .insert({
        definition_id: data.definitionId,
        name: data.name,
        cron: data.cron,
        format: data.format ?? "xlsx",
        filters: (data.filters ?? {}) as never,
        recipient_emails: data.recipientEmails ?? [],
        created_by: userId,
        next_run_at: new Date(Date.now() + 60_000).toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id as string };
  });

/** List recent runs (admin sees all, others see their own — enforced by RLS). */
export const listReportRuns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { definitionId?: string; limit?: number }) =>
    z.object({ definitionId: z.string().uuid().optional(), limit: z.number().int().min(1).max(200).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    let q = supabase
      .from("report_runs")
      .select("id, definition_id, status, format, row_count, artifact_url, error, created_at, finished_at")
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.definitionId) q = q.eq("definition_id", data.definitionId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });
