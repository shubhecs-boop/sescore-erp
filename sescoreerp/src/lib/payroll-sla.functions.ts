import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export const getSlaSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("payroll_sla_settings").select("*").eq("id", "global").maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? { id: "global", reminder_hours: 24, escalation_hours: 48, enabled: true };
  });

export const updateSlaSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      reminder_hours: z.number().int().min(1).max(720),
      escalation_hours: z.number().int().min(1).max(720),
      enabled: z.boolean(),
    }).refine((v) => v.escalation_hours >= v.reminder_hours, {
      message: "Escalation window must be ≥ reminder window",
      path: ["escalation_hours"],
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("payroll_sla_settings").upsert({
      id: "global",
      reminder_hours: data.reminder_hours,
      escalation_hours: data.escalation_hours,
      enabled: data.enabled,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Scans pending_approval payroll runs and emits in-app reminders / escalations
 * when the configured SLA windows are breached. Idempotent — uses
 * reminder_sent_at / escalation_sent_at columns on payroll_runs to avoid duplicates.
 *
 * Called from the public cron hook at /api/public/hooks/payroll-sla-check.
 */
export async function runPayrollSlaCheck() {
  const { data: settings } = await supabaseAdmin
    .from("payroll_sla_settings").select("*").eq("id", "global").maybeSingle();

  const enabled = settings?.enabled ?? true;
  const reminderH = Number(settings?.reminder_hours ?? 24);
  const escalationH = Number(settings?.escalation_hours ?? 48);
  if (!enabled) return { ok: true, skipped: "disabled" };

  const now = new Date();
  const reminderCutoff = new Date(now.getTime() - reminderH * 3600_000).toISOString();
  const escalationCutoff = new Date(now.getTime() - escalationH * 3600_000).toISOString();

  const { data: runs } = await supabaseAdmin
    .from("payroll_runs")
    .select("id,period_year,period_month,total_net,submitted_at,submitted_by,reminder_sent_at,escalation_sent_at,total_gross,total_deductions")
    .eq("status", "pending_approval");

  // Approver pool (admins / HR / accounts)
  const { data: approverRoles } = await supabaseAdmin
    .from("user_roles").select("user_id").in("role", ["super_admin", "admin", "accounts", "hr"]);
  const approverIds = [...new Set((approverRoles ?? []).map((r: any) => r.user_id).filter(Boolean))];

  // Escalation pool (super_admin / admin only)
  const { data: escRoles } = await supabaseAdmin
    .from("user_roles").select("user_id").in("role", ["super_admin", "admin"]);
  const escalationIds = [...new Set((escRoles ?? []).map((r: any) => r.user_id).filter(Boolean))];

  let reminders = 0;
  let escalations = 0;
  const nowIso = now.toISOString();

  for (const run of runs ?? []) {
    if (!run.submitted_at) continue;
    const submittedAt = run.submitted_at as string;
    const period = `${MONTHS[(run.period_month ?? 1) - 1]} ${run.period_year}`;
    const totals = { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions };

    // Escalation (takes precedence — covers cases where reminder was missed too)
    if (submittedAt <= escalationCutoff && !run.escalation_sent_at) {
      const recipients = new Set<string>(escalationIds);
      if (run.submitted_by) recipients.add(run.submitted_by);
      const rows = [...recipients].map((uid) => ({
        user_id: uid,
        type: "payroll_escalation",
        title: `ESCALATION: payroll ${period} pending > ${escalationH}h`,
        body: `Net ₹${Number(run.total_net ?? 0).toLocaleString("en-IN")} • submitted ${submittedAt}. Approval is overdue.`,
        link: "/hrms/payroll/approvals",
        related_table: "payroll_runs",
        related_id: run.id,
      }));
      if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
      await supabaseAdmin.from("payroll_runs")
        .update({ escalation_sent_at: nowIso, reminder_sent_at: run.reminder_sent_at ?? nowIso })
        .eq("id", run.id);
      await supabaseAdmin.from("payroll_approvals").insert({
        payroll_run_id: run.id,
        action: "escalation",
        actor_id: run.submitted_by ?? "00000000-0000-0000-0000-000000000000",
        actor_name: "SLA monitor",
        actor_role: "system",
        comment: `Auto-escalation: pending > ${escalationH}h`,
        previous_status: "pending_approval",
        new_status: "pending_approval",
        snapshot_totals: totals,
      });
      escalations++;
      continue;
    }

    // Reminder
    if (submittedAt <= reminderCutoff && !run.reminder_sent_at) {
      const recipients = new Set<string>(approverIds);
      if (run.submitted_by) recipients.add(run.submitted_by);
      const rows = [...recipients].map((uid) => ({
        user_id: uid,
        type: "payroll_reminder",
        title: `Reminder: payroll ${period} awaiting approval`,
        body: `Net ₹${Number(run.total_net ?? 0).toLocaleString("en-IN")} • submitted ${submittedAt}. Pending > ${reminderH}h.`,
        link: "/hrms/payroll/approvals",
        related_table: "payroll_runs",
        related_id: run.id,
      }));
      if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
      await supabaseAdmin.from("payroll_runs").update({ reminder_sent_at: nowIso }).eq("id", run.id);
      await supabaseAdmin.from("payroll_approvals").insert({
        payroll_run_id: run.id,
        action: "reminder",
        actor_id: run.submitted_by ?? "00000000-0000-0000-0000-000000000000",
        actor_name: "SLA monitor",
        actor_role: "system",
        comment: `Auto-reminder: pending > ${reminderH}h`,
        previous_status: "pending_approval",
        new_status: "pending_approval",
        snapshot_totals: totals,
      });
      reminders++;
    }
  }

  return { ok: true, reminders, escalations, scanned: runs?.length ?? 0 };
}

export const triggerSlaCheckNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Restrict to admins/HR/accounts via the auth-middleware-loaded supabase client (RLS enforced on settings read)
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const allow = (roles ?? []).some((r: any) => ["super_admin", "admin", "hr", "accounts"].includes(r.role));
    if (!allow) throw new Error("Forbidden");
    return runPayrollSlaCheck();
  });
