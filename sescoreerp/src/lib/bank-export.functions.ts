import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export interface BankRow {
  employee_id: string;
  employee_code: string;
  full_name: string;
  email: string | null;
  bank_name: string | null;
  bank_account: string | null;
  ifsc: string | null;
  upi_vpa: string | null;
  net_pay: number;
  pan: string | null;
}

export const listApprovedRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("payroll_runs")
      .select("id, period_year, period_month, total_net, total_gross, status, approved_by")
      .eq("status", "approved")
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  });

export const getBankExportRows = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: run, error: runErr } = await supabase
      .from("payroll_runs")
      .select("id, period_year, period_month, status, total_net, total_gross, approved_at, approved_by, approval_comment, submitted_at, submitted_by")
      .eq("id", data.runId)
      .single();
    if (runErr || !run) throw new Error(runErr?.message || "Run not found");
    if (run.status !== "approved") throw new Error("Bank file can only be exported for APPROVED runs");

    let approver: { full_name: string | null; email: string | null } | null = null;
    if (run.approved_by) {
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", run.approved_by)
        .maybeSingle();
      approver = p ?? null;
    }

    const { data: slips, error: slipErr } = await supabase
      .from("payslips")
      .select("employee_id, net_pay, employees(id, employee_code, full_name, email, bank_name, bank_account, ifsc, pan)")
      .eq("payroll_run_id", data.runId);
    if (slipErr) throw new Error(slipErr.message);

    const rows: BankRow[] = (slips || [])
      .filter((s: any) => s.employees && Number(s.net_pay || 0) > 0)
      .map((s: any) => ({
        employee_id: s.employees.id,
        employee_code: s.employees.employee_code,
        full_name: s.employees.full_name,
        email: s.employees.email,
        bank_name: s.employees.bank_name,
        bank_account: s.employees.bank_account,
        ifsc: s.employees.ifsc,
        upi_vpa: null,
        net_pay: Number(s.net_pay || 0),
        pan: s.employees.pan,
      }))
      .sort((a, b) => a.employee_code.localeCompare(b.employee_code));

    const issues = rows
      .map((r) => {
        const missing: string[] = [];
        if (!r.bank_account) missing.push("account");
        if (!r.ifsc) missing.push("IFSC");
        if (!r.full_name) missing.push("name");
        return missing.length ? { code: r.employee_code, name: r.full_name, missing } : null;
      })
      .filter(Boolean);

    return {
      run,
      approver,
      rows,
      issues,
      totals: {
        count: rows.length,
        amount: rows.reduce((a, r) => a + r.net_pay, 0),
      },
    };
  });

// Write an audit trail row when a bank file is downloaded.
export const recordBankExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    runId: z.string().uuid(),
    format: z.string().min(1).max(20),
    row_count: z.number().int().nonnegative(),
    total_amount: z.number().nonnegative(),
  }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_log").insert({
      user_id: userId,
      action: "payroll_bank_export.download",
      table_name: "payroll_runs",
      record_id: data.runId,
      details: {
        format: data.format,
        row_count: data.row_count,
        total_amount: data.total_amount,
      },
    });
    return { ok: true };
  });

