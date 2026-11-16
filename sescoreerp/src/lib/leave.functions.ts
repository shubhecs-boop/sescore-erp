import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

const LEAVE_TYPES = ["casual", "sick", "earned", "unpaid", "comp_off", "maternity", "paternity"] as const;

const HalfPeriod = z.enum(["AM", "PM"]).nullable().optional();
const ApplySchema = z.object({
  employee_id: z.string().uuid(),
  leave_type: z.enum(LEAVE_TYPES),
  start_date: z.string(),
  end_date: z.string(),
  reason: z.string().max(2000).optional(),
  override_nonworking: z.boolean().optional(),
  start_half_period: HalfPeriod,
  end_half_period: HalfPeriod,
});

function eachDateISO(start: string, end: string): string[] {
  const out: string[] = [];
  const s = new Date(start), e = new Date(end);
  for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Half-day semantics:
 * - Single day + start_half_period set => 0.5 day (that AM or PM only).
 * - Multi day + start_half_period='PM' => first day counts 0.5 (skip morning).
 * - Multi day + end_half_period='AM' => last day counts 0.5 (skip afternoon).
 */
function computeTotalDays(start: string, end: string, sh: string | null | undefined, eh: string | null | undefined): number {
  const s = new Date(start), e = new Date(end);
  const days = Math.floor((e.getTime() - s.getTime()) / 86400000) + 1;
  if (days <= 0) return 0;
  if (days === 1) return sh || eh ? 0.5 : 1;
  let total = days;
  if (sh === "PM") total -= 0.5;
  if (eh === "AM") total -= 0.5;
  return total;
}

export const applyLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => ApplySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Verify ownership or HR/admin
    const { data: emp } = await supabase.from("employees").select("user_id").eq("id", data.employee_id).single();
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const priv = (roles ?? []).some((r) => ["super_admin", "admin", "hr"].includes(r.role));
    if (!priv && emp?.user_id !== userId) throw new Response("Forbidden", { status: 403 });

    const sh = data.start_half_period ?? null;
    const eh = data.end_half_period ?? null;
    // For single-day half: only one period allowed
    if (data.start_date === data.end_date && sh && eh && sh !== eh) {
      throw new Error("Single-day half-day leave: pick only AM or PM");
    }
    const total = computeTotalDays(data.start_date, data.end_date, sh, eh);
    if (total <= 0) throw new Error("Invalid date range");

    // Validate against weekends + company holidays (HR/admin can override)
    const dates = eachDateISO(data.start_date, data.end_date);
    const weekends = dates.filter((d) => {
      const dow = new Date(d + "T00:00:00").getDay();
      return dow === 0 || dow === 6;
    });
    const { data: holidays } = await supabase
      .from("company_holidays")
      .select("holiday_date,name,is_optional")
      .gte("holiday_date", data.start_date)
      .lte("holiday_date", data.end_date);
    const mandatoryHolidays = (holidays ?? []).filter((h) => !h.is_optional);
    const blocked = [...new Set([...weekends, ...mandatoryHolidays.map((h) => h.holiday_date)])];

    if (blocked.length > 0) {
      if (!(priv && data.override_nonworking)) {
        const names = mandatoryHolidays.map((h) => `${h.holiday_date} (${h.name})`).join(", ");
        const wkLabel = weekends.length ? `${weekends.length} weekend day(s)` : "";
        const parts = [wkLabel, names].filter(Boolean).join(" and ");
        throw new Error(
          priv
            ? `Request includes ${parts}. Toggle "Override non-working days" to apply anyway.`
            : `Cannot apply leave on ${parts}. Contact HR if an exception is needed.`,
        );
      }
    }

    const { data: row, error } = await supabaseAdmin.from("leave_requests").insert({
      employee_id: data.employee_id,
      leave_type: data.leave_type,
      start_date: data.start_date,
      end_date: data.end_date,
      total_days: total,
      reason: data.reason ?? null,
      status: "pending",
      start_half_period: sh,
      end_half_period: eh,
    }).select("*, employees:employee_id(full_name, reporting_manager_id)").single();
    if (error) throw new Error(error.message);

    // Notify approvers (reporting manager + HR/admin users) — best-effort, non-fatal
    try {
      const approverIds = new Set<string>();
      const { data: emp } = await supabaseAdmin
        .from("employees")
        .select("full_name, reporting_manager_id")
        .eq("id", data.employee_id)
        .single();
      const empName = emp?.full_name ?? "An employee";
      if (emp?.reporting_manager_id) {
        const { data: mgr } = await supabaseAdmin
          .from("employees").select("user_id").eq("id", emp.reporting_manager_id).maybeSingle();
        if (mgr?.user_id) approverIds.add(mgr.user_id);
      }
      const { data: hrRoles } = await supabaseAdmin
        .from("user_roles").select("user_id").in("role", ["super_admin", "admin", "hr"]);
      for (const r of hrRoles ?? []) if (r.user_id && r.user_id !== userId) approverIds.add(r.user_id);
      approverIds.delete(userId);

      const period = sh || eh ? ` (${[sh && `start ${sh}`, eh && `end ${eh}`].filter(Boolean).join(", ")})` : "";
      const title = `Leave request from ${empName}`;
      const body = `${data.leave_type.replace("_", " ")} • ${data.start_date} → ${data.end_date} • ${total} day${total === 1 ? "" : "s"}${period}`;
      const rows = [...approverIds].map((uid) => ({
        user_id: uid,
        type: "leave_request",
        title,
        body,
        link: "/hrms/leave",
        related_table: "leave_requests",
        related_id: row.id,
      }));
      if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
    } catch (e) {
      console.error("notify approvers failed", e);
    }

    return { ok: true, id: row.id, total_days: total };
  });

export const decideLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ leave_id: z.string().uuid(), decision: z.enum(["approved", "rejected"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = (roles ?? []).some((r) => ["super_admin", "admin", "hr", "project_manager"].includes(r.role));
    if (!allowed) throw new Response("Forbidden", { status: 403 });

    const { data: lr } = await supabaseAdmin.from("leave_requests").select("*").eq("id", data.leave_id).single();
    if (!lr) throw new Error("Leave not found");
    if (lr.status !== "pending") throw new Error("Already decided");

    if (data.decision === "approved") {
      const year = new Date(lr.start_date).getFullYear();
      // Ensure balance row exists
      await supabaseAdmin.rpc("seed_leave_balances", { _employee_id: lr.employee_id, _year: year });
      // Check balance (skip for unpaid)
      if (lr.leave_type !== "unpaid") {
        const { data: bal } = await supabaseAdmin.from("leave_balances").select("*")
          .eq("employee_id", lr.employee_id).eq("year", year).eq("leave_type", lr.leave_type).single();
        const available = Number(bal?.allocated ?? 0) + Number(bal?.carried_forward ?? 0) - Number(bal?.used ?? 0);
        if (available < Number(lr.total_days)) {
          throw new Error(`Insufficient ${lr.leave_type} balance: ${available} available, ${lr.total_days} requested`);
        }
        await supabaseAdmin.from("leave_balances").update({ used: Number(bal?.used ?? 0) + Number(lr.total_days) })
          .eq("employee_id", lr.employee_id).eq("year", year).eq("leave_type", lr.leave_type);
      }

      // Mark attendance for each day. Half-day -> 'half_day'; otherwise 'leave'.
      const dates: string[] = [];
      const s = new Date(lr.start_date), e = new Date(lr.end_date);
      for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
        dates.push(d.toISOString().slice(0, 10));
      }
      const sh: string | null = lr.start_half_period ?? null;
      const eh: string | null = lr.end_half_period ?? null;
      const isSingleDay = dates.length === 1;
      for (const d of dates) {
        let status: "leave" | "half_day" = "leave";
        let portion = "full day";
        if (isSingleDay && (sh || eh)) {
          status = "half_day";
          portion = (sh || eh) === "AM" ? "AM half" : "PM half";
        } else if (!isSingleDay && d === dates[0] && sh === "PM") {
          status = "half_day"; portion = "PM half";
        } else if (!isSingleDay && d === dates[dates.length - 1] && eh === "AM") {
          status = "half_day"; portion = "AM half";
        }
        const notes = `Leave: ${lr.leave_type} (${portion})`;
        const { data: existing } = await supabaseAdmin.from("attendance").select("id")
          .eq("employee_id", lr.employee_id).eq("attendance_date", d).maybeSingle();
        if (existing) {
          await supabaseAdmin.from("attendance").update({ status, notes }).eq("id", existing.id);
        } else {
          await supabaseAdmin.from("attendance").insert({
            employee_id: lr.employee_id, attendance_date: d, status, notes,
          });
        }
      }
    }

    const { error } = await supabaseAdmin.from("leave_requests").update({
      status: data.decision, approver_id: userId, approved_at: new Date().toISOString(),
    }).eq("id", data.leave_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const seedAllBalances = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ year: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    if (!(roles ?? []).some((r) => ["super_admin", "admin", "hr"].includes(r.role))) throw new Response("Forbidden", { status: 403 });
    const { data: emps } = await supabaseAdmin.from("employees").select("id").eq("employment_status", "active");
    let n = 0;
    for (const e of emps ?? []) {
      await supabaseAdmin.rpc("seed_leave_balances", { _employee_id: e.id, _year: data.year });
      n++;
    }
    return { ok: true, seeded: n };
  });
