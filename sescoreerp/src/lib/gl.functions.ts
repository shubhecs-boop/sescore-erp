import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertPeriodOpen(supabase: any, date: string) {
  const { data, error } = await supabase.rpc("is_period_locked", { p_date: date });
  if (error) throw new Error(`Period lock check failed: ${error.message}`);
  if (data === true) throw new Error(`Accounting period for ${date} is closed. Reopen it from Finance → Period Close before posting.`);
}


/**
 * Posts a payroll run to the General Ledger as a balanced journal entry.
 * Dr: Salaries & Wages (gross)
 * Cr: Statutory Payables (PF + ESI + PT + TDS)
 * Cr: Salary Payable (net pay)
 */
export const postPayrollToGL = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ run_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    const { data: run, error: runErr } = await supabase.from("payroll_runs")
      .select("id, period_year, period_month, status, total_gross, total_deductions, total_net").eq("id", data.run_id).single();
    if (runErr || !run) throw new Error(runErr?.message ?? "Payroll run not found");
    if (run.status !== "approved" && run.status !== "paid") throw new Error("Only approved runs can be posted to GL");

    const { data: existing } = await supabase.from("journal_entries").select("id").eq("source","payroll").eq("source_id", run.id).maybeSingle();
    if (existing) throw new Error("This payroll run is already posted to GL");

    const { data: slips } = await supabase.from("payslips").select("pf, esi, pt, tds").eq("payroll_run_id", run.id);
    const totalPF = (slips ?? []).reduce((s, x) => s + Number(x.pf || 0), 0);
    const totalESI = (slips ?? []).reduce((s, x) => s + Number(x.esi || 0), 0);
    const totalPT = (slips ?? []).reduce((s, x) => s + Number(x.pt || 0), 0);
    const totalTDS = (slips ?? []).reduce((s, x) => s + Number(x.tds || 0), 0);
    const totalStatutory = totalPF + totalESI + totalPT + totalTDS;
    const gross = Number(run.total_gross || 0);
    const net = Number(run.total_net || 0);

    const { data: accounts } = await supabase.from("chart_of_accounts").select("id, code").in("code", ["5100","2100","2110"]);
    const acc = (code: string) => accounts?.find((a) => a.code === code)?.id;
    const salaryExp = acc("5100"); const statutory = acc("2100"); const salaryPayable = acc("2110");
    if (!salaryExp || !statutory || !salaryPayable) throw new Error("Missing accounts 5100/2100/2110 in chart of accounts");

    const entryNo = `PAY-${run.period_year}-${String(run.period_month).padStart(2, "0")}`;
    const entryDate = new Date(run.period_year, run.period_month - 1, 28).toISOString().slice(0, 10);
    await assertPeriodOpen(supabase, entryDate);

    const { data: je, error: jeErr } = await supabase.from("journal_entries").insert({
      entry_no: entryNo, entry_date: entryDate,
      narration: `Payroll for ${run.period_month}/${run.period_year}`,
      source: "payroll", source_id: run.id, status: "posted",
      total_debit: gross, total_credit: gross,
    }).select("id").single();
    if (jeErr) throw new Error(jeErr.message);

    const lines = [
      { entry_id: je.id, account_id: salaryExp, debit: gross, credit: 0, narration: "Gross salary expense" },
      ...(totalStatutory > 0 ? [{ entry_id: je.id, account_id: statutory, debit: 0, credit: totalStatutory, narration: `PF ${totalPF}, ESI ${totalESI}, PT ${totalPT}, TDS ${totalTDS}` }] : []),
      { entry_id: je.id, account_id: salaryPayable, debit: 0, credit: net, narration: "Net pay payable to employees" },
    ];
    const { error: linesErr } = await supabase.from("journal_lines").insert(lines);
    if (linesErr) throw new Error(linesErr.message);

    return { entry_id: je.id, entry_no: entryNo, total_debit: gross, total_credit: gross };
  });

/**
 * Post a sales (GST) invoice to the GL.
 * Dr: Trade Receivables (1100) — total
 * Cr: Project Revenue (4000) — basic
 * Cr: GST Payable (2200) — cgst+sgst+igst
 */
export const postSalesInvoiceToGL = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ invoice_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: inv, error } = await supabase.from("gst_invoices")
      .select("id, invoice_no, invoice_date, basic_amount, cgst, sgst, igst, total, status")
      .eq("id", data.invoice_id).single();
    if (error || !inv) throw new Error(error?.message ?? "Invoice not found");

    const { data: existing } = await supabase.from("journal_entries").select("id")
      .eq("source", "sales_invoice").eq("source_id", inv.id).maybeSingle();
    if (existing) throw new Error("Invoice already posted to GL");

    const { data: accounts } = await supabase.from("chart_of_accounts").select("id, code")
      .in("code", ["1100", "4000", "2200"]);
    const acc = (c: string) => accounts?.find((a) => a.code === c)?.id;
    const ar = acc("1100"); const sales = acc("4000"); const gst = acc("2200");
    if (!ar || !sales || !gst) throw new Error("Missing accounts 1100/4000/2200");
    await assertPeriodOpen(supabase, inv.invoice_date ?? new Date().toISOString().slice(0, 10));

    const total = Number(inv.total ?? 0);
    const basic = Number(inv.basic_amount ?? 0);
    const taxes = Number(inv.cgst ?? 0) + Number(inv.sgst ?? 0) + Number(inv.igst ?? 0);

    const { data: je, error: jeErr } = await supabase.from("journal_entries").insert({
      entry_no: `SI-${inv.invoice_no}`,
      entry_date: inv.invoice_date ?? new Date().toISOString().slice(0, 10),
      narration: `Sales invoice ${inv.invoice_no}`,
      source: "sales_invoice", source_id: inv.id, status: "posted",
      total_debit: total, total_credit: total,
    }).select("id").single();
    if (jeErr) throw new Error(jeErr.message);

    const lines = [
      { entry_id: je.id, account_id: ar, debit: total, credit: 0, narration: "Customer receivable" },
      { entry_id: je.id, account_id: sales, debit: 0, credit: basic, narration: "Sales revenue" },
      ...(taxes > 0 ? [{ entry_id: je.id, account_id: gst, debit: 0, credit: taxes, narration: "GST output" }] : []),
    ];
    const { error: lErr } = await supabase.from("journal_lines").insert(lines);
    if (lErr) throw new Error(lErr.message);

    await supabase.from("gst_invoices").update({ status: inv.status === "draft" ? "posted" : inv.status }).eq("id", inv.id);
    return { entry_id: je.id };
  });

/**
 * Post a customer receipt to the GL.
 * Dr: Cash & Bank (1000) — amount
 * Cr: Trade Receivables (1100) — amount
 */
export const postReceiptToGL = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ receipt_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: r, error } = await supabase.from("invoice_receipts")
      .select("id, receipt_no, receipt_date, amount, invoice_id, reference").eq("id", data.receipt_id).single();
    if (error || !r) throw new Error(error?.message ?? "Receipt not found");

    const { data: existing } = await supabase.from("journal_entries").select("id")
      .eq("source", "receipt").eq("source_id", r.id).maybeSingle();
    if (existing) throw new Error("Receipt already posted");

    const { data: accs } = await supabase.from("chart_of_accounts").select("id, code").in("code", ["1000", "1100"]);
    const bank = accs?.find((a) => a.code === "1000")?.id;
    const ar = accs?.find((a) => a.code === "1100")?.id;
    if (!bank || !ar) throw new Error("Missing accounts 1000/1100");
    await assertPeriodOpen(supabase, r.receipt_date);

    const amt = Number(r.amount);
    const { data: je, error: jeErr } = await supabase.from("journal_entries").insert({
      entry_no: `RCP-${r.receipt_no || r.id.slice(0, 8)}`,
      entry_date: r.receipt_date,
      narration: `Receipt against invoice ${r.invoice_id}`,
      source: "receipt", source_id: r.id, status: "posted",
      total_debit: amt, total_credit: amt,
    }).select("id").single();
    if (jeErr) throw new Error(jeErr.message);

    const { error: lErr } = await supabase.from("journal_lines").insert([
      { entry_id: je.id, account_id: bank, debit: amt, credit: 0, narration: "Bank receipt" },
      { entry_id: je.id, account_id: ar, debit: 0, credit: amt, narration: "Receivable settled" },
    ]);
    if (lErr) throw new Error(lErr.message);
    return { entry_id: je.id };
  });

/**
 * Post a vendor bill payment to the GL.
 * Dr: Trade Payables (2000)
 * Cr: Cash & Bank (1000)
 */
export const postBillPaymentToGL = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ payment_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: p, error } = await supabase.from("bill_payments")
      .select("id, payment_date, amount, bill_id, reference").eq("id", data.payment_id).single();
    if (error || !p) throw new Error(error?.message ?? "Payment not found");

    const { data: existing } = await supabase.from("journal_entries").select("id")
      .eq("source", "bill_payment").eq("source_id", p.id).maybeSingle();
    if (existing) throw new Error("Payment already posted");

    const { data: accs } = await supabase.from("chart_of_accounts").select("id, code").in("code", ["1000", "2000"]);
    const bank = accs?.find((a) => a.code === "1000")?.id;
    const ap = accs?.find((a) => a.code === "2000")?.id;
    if (!bank || !ap) throw new Error("Missing accounts 1000/2000");
    await assertPeriodOpen(supabase, p.payment_date);

    const amt = Number(p.amount);
    const { data: je, error: jeErr } = await supabase.from("journal_entries").insert({
      entry_no: `PMT-${p.id.slice(0, 8)}`,
      entry_date: p.payment_date,
      narration: `Payment against bill ${p.bill_id}`,
      source: "bill_payment", source_id: p.id, status: "posted",
      total_debit: amt, total_credit: amt,
    }).select("id").single();
    if (jeErr) throw new Error(jeErr.message);

    const { error: lErr } = await supabase.from("journal_lines").insert([
      { entry_id: je.id, account_id: ap, debit: amt, credit: 0, narration: "Vendor payable settled" },
      { entry_id: je.id, account_id: bank, debit: 0, credit: amt, narration: "Bank payment" },
    ]);
    if (lErr) throw new Error(lErr.message);
    return { entry_id: je.id };
  });
