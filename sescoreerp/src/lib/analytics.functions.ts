import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertAnyRole } from "@/lib/rbac-server";

const ADMIN_ROLES = ["super_admin", "admin", "accounts", "project_manager"] as const;

export const listAnalyticsAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: { status?: "open" | "acknowledged" | "resolved" | "all"; kind?: string; limit?: number }) => i ?? {},
  )
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...ADMIN_ROLES]);
    let q = supabaseAdmin
      .from("analytics_alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));
    if (data.status && data.status !== "all") q = q.eq("status", data.status);
    if (data.kind) q = q.eq("kind", data.kind);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { rows: rows ?? [] };
  });

export const getAnalyticsKpiSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyRole(context.supabase, context.userId, [...ADMIN_ROLES]);
    const { data, error } = await supabaseAdmin.from("mv_kpi_daily").select("*").maybeSingle();
    if (error) throw new Error(error.message);
    const { data: refresh } = await supabaseAdmin
      .from("analytics_refresh_log")
      .select("view_name, finished_at, error")
      .order("started_at", { ascending: false })
      .limit(12);
    return { kpi: data ?? null, recent_refreshes: refresh ?? [] };
  });

export const setAnalyticsAlertStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), status: z.enum(["open", "acknowledged", "resolved"]) }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_analytics_alert_status", {
      _alert_id: data.id,
      _status: data.status,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const refreshAnalyticsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyRole(context.supabase, context.userId, ["super_admin", "admin"]);
    const { data: refresh, error: e1 } = await supabaseAdmin.rpc("refresh_analytics_views");
    if (e1) throw new Error(e1.message);
    const { data: detected, error: e2 } = await supabaseAdmin.rpc("detect_analytics_anomalies");
    if (e2) throw new Error(e2.message);
    return { refresh, detected };
  });
