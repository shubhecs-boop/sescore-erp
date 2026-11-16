import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

/**
 * Drains due report_schedules. Called by pg_cron every 5 minutes.
 * For each due schedule:
 *  - run the report (fetch source rows, build artifact, upload to 'reports' bucket)
 *  - record a report_runs row
 *  - enqueue an in-app notification for each recipient with the signed download URL
 *  - bump next_run_at by 1 day (simple cadence; cron parsing kept minimal here)
 */
export const Route = createFileRoute("/api/public/hooks/reports-run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request); if (unauth) return unauth;
        try {
          const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
            auth: { persistSession: false, autoRefreshToken: false },
          });

          const { data: schedules, error } = await sb.rpc("claim_due_report_schedules", { _limit: 10 });
          if (error) throw error;

          let ok = 0;
          let failed = 0;

          for (const s of (schedules as any[]) ?? []) {
            try {
              const { data: def } = await sb
                .from("report_definitions")
                .select("id, code, source, columns, default_filters, default_format, created_by")
                .eq("id", s.definition_id)
                .maybeSingle();
              if (!def) throw new Error("definition missing");

              // Whitelist of allowed source tables — must match reports.functions.ts.
              // Every entry MUST have a tenant-scoping path below; otherwise the
              // cron would leak data across companies because it runs with the
              // service role and bypasses RLS.
              const ALLOWED_SOURCES = new Set([
                "gst_invoices", "vendor_invoices", "purchase_orders",
                "ra_bills", "sc_ra_bills", "grns", "leave_requests", "employees",
              ]);
              if (!ALLOWED_SOURCES.has(def.source as string)) {
                throw new Error(`source ${def.source} not allowed`);
              }

              const filters = { ...(def.default_filters as any), ...(s.filters as any) };

              // Look up the schedule creator's company so the cron run is
              // scoped to that tenant — NOT every tenant in the database.
              const { data: creatorProfile } = await sb
                .from("profiles")
                .select("company_id")
                .eq("id", s.created_by ?? def.created_by)
                .maybeSingle();
              const creatorCompanyId = (creatorProfile as any)?.company_id ?? null;
              if (!creatorCompanyId) {
                throw new Error(`Cannot run scheduled report ${def.code}: schedule creator has no company assignment`);
              }

              const TABLES_WITH_COMPANY = new Set([
                "employees","gst_invoices","purchase_orders",
                "ra_bills","sc_ra_bills","vendor_invoices",
              ]);

              let srcQuery: any = sb.from(def.source as any).select("*").limit(5000);
              if (TABLES_WITH_COMPANY.has(def.source as string)) {
                srcQuery = srcQuery.eq("company_id", creatorCompanyId);
              } else if (def.source === "grns") {
                // grns → scope via purchase_orders.company_id
                const { data: poRows } = await sb
                  .from("purchase_orders")
                  .select("id")
                  .eq("company_id", creatorCompanyId)
                  .limit(10000);
                const poIds = ((poRows as any[]) ?? []).map((r) => r.id);
                if (poIds.length === 0) {
                  srcQuery = srcQuery.in("po_id", ["00000000-0000-0000-0000-000000000000"]);
                } else {
                  srcQuery = srcQuery.in("po_id", poIds);
                }
              } else if (def.source === "leave_requests") {
                // leave_requests → scope via employees.company_id
                const { data: empRows } = await sb
                  .from("employees")
                  .select("id")
                  .eq("company_id", creatorCompanyId)
                  .limit(10000);
                const empIds = ((empRows as any[]) ?? []).map((r) => r.id);
                if (empIds.length === 0) {
                  srcQuery = srcQuery.in("employee_id", ["00000000-0000-0000-0000-000000000000"]);
                } else {
                  srcQuery = srcQuery.in("employee_id", empIds);
                }
              } else {
                throw new Error(`source ${def.source} has no tenant scoping path`);
              }
              const { data: rows } = await srcQuery;
              const cols = (def.columns as any[]) ?? [];

              const ws = XLSX.utils.aoa_to_sheet([
                cols.map((c) => c.label),
                ...((rows as any[]) ?? []).map((r) =>
                  cols.map((c) => (r?.[c.key] == null ? "" : c.format === "money" ? Number(r[c.key]) : r[c.key])),
                ),
              ]);
              const fmt = (s.format as string) === "csv" ? "csv" : "xlsx";
              const wb = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wb, ws, (def.code as string).slice(0, 28));

              const bytes =
                fmt === "csv"
                  ? new TextEncoder().encode(XLSX.utils.sheet_to_csv(ws))
                  : new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
              const mime =
                fmt === "csv"
                  ? "text/csv"
                  : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

              const path = `${def.code}/scheduled/${s.id}/${Date.now()}.${fmt}`;
              await sb.storage.from("reports").upload(path, bytes, { contentType: mime, upsert: true });
              const { data: signed } = await sb.storage.from("reports").createSignedUrl(path, 60 * 60 * 24 * 7);

              const { data: run } = await sb
                .from("report_runs")
                .insert({
                  definition_id: def.id,
                  schedule_id: s.id,
                  status: "success",
                  format: fmt,
                  filters: filters as any,
                  row_count: ((rows as any[]) ?? []).length,
                  artifact_bucket: "reports",
                  artifact_path: path,
                  artifact_url: signed?.signedUrl ?? null,
                  finished_at: new Date().toISOString(),
                })
                .select("id")
                .single();

              // Notify recipients (user_ids only — emails handled by Phase 2 drain when notify_users runs)
              if (s.recipients && (s.recipients as string[]).length > 0) {
                await sb.rpc("notify_users", {
                  _user_ids: s.recipients,
                  _type: "report.delivered",
                  _title: `Report ready: ${s.name}`,
                  _body: `Generated ${((rows as any[]) ?? []).length} rows`,
                  _link: signed?.signedUrl ?? "/admin/reports",
                  _related_table: "report_runs",
                  _related_id: run?.id ?? null,
                });
              }

              await sb
                .from("report_schedules")
                .update({ next_run_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() })
                .eq("id", s.id);

              ok++;
            } catch (e: any) {
              await sb.from("report_runs").insert({
                definition_id: s.definition_id,
                schedule_id: s.id,
                status: "failed",
                format: s.format,
                error: e?.message ?? String(e),
                finished_at: new Date().toISOString(),
              });
              failed++;
            }
          }
          return Response.json({ ok: true, claimed: schedules?.length ?? 0, success: ok, failed });
        } catch (e: any) {
          return Response.json({ ok: false, error: e?.message ?? String(e) }, { status: 500 });
        }
      },
    },
  },
});
