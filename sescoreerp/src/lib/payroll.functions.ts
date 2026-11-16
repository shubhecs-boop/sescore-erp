import { createServerFn } from "@tanstack/react-start";
import { computeTax, type Regime } from "./income-tax";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

interface RunInput { year: number; month: number; }

const PF_RATE = 0.12;
const ESI_EMP_RATE = 0.0075;
const ESI_LIMIT = 21000;
const PT_FLAT = 200;

function daysInMonth(y: number, m: number) { return new Date(y, m, 0).getDate(); }

async function aiExplain(payload: object): Promise<{ explanation: string; anomaly: boolean; reason: string | null }> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { explanation: "AI explanation unavailable (no API key)", anomaly: false, reason: null };
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are a payroll auditor. Given a single employee's monthly payslip JSON, return STRICT JSON: {\"explanation\":\"2-3 sentence plain-English breakdown of how net pay was reached\",\"anomaly\":boolean,\"reason\":\"if anomaly true, brief reason; else null\"}. Flag anomaly when: net pay <40% of gross, very high deductions vs CTC band, days_worked < 5 with full salary, or unusually high overtime." },
          { role: "user", content: JSON.stringify(payload) },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) return { explanation: `AI error ${res.status}`, anomaly: false, reason: null };
    const j = await res.json() as { choices: { message: { content: string } }[] };
    const parsed = JSON.parse(j.choices[0].message.content) as { explanation: string; anomaly: boolean; reason: string | null };
    return { explanation: parsed.explanation, anomaly: !!parsed.anomaly, reason: parsed.reason ?? null };
  } catch (e: any) {
    return { explanation: `AI error: ${e.message}`, anomaly: false, reason: null };
  }
}

export const runPayroll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: RunInput) => {
    if (!d || typeof d.year !== "number" || typeof d.month !== "number") throw new Error("year and month required");
    if (d.month < 1 || d.month > 12) throw new Error("month 1-12");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Authorization: admin / hr / accounts
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = (roles ?? []).some((r) => ["super_admin", "admin", "hr", "accounts"].includes(r.role));
    if (!allowed) throw new Response("Forbidden", { status: 403 });

    // Tenant scoping: payroll runs must be per-company. Read the caller's
    // company from their profile and refuse if unset.
    const { data: prof } = await supabase.from("profiles").select("company_id").eq("id", userId).maybeSingle();
    const companyId = (prof as any)?.company_id ?? null;
    if (!companyId) throw new Error("Your profile has no company assigned — cannot run payroll.");

    const { year, month } = data;
    const totalDays = daysInMonth(year, month);
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const end = `${year}-${String(month).padStart(2, "0")}-${String(totalDays).padStart(2, "0")}`;

    // Block duplicate run for the same period IN THE SAME COMPANY
    const { data: existing } = await supabaseAdmin
      .from("payroll_runs").select("id")
      .eq("period_year", year).eq("period_month", month)
      .eq("company_id", companyId)
      .maybeSingle();
    if (existing) throw new Error(`Payroll for ${year}-${month} already exists`);

    // Create run
    const { data: run, error: runErr } = await supabaseAdmin
      .from("payroll_runs")
      .insert({ period_year: year, period_month: month, status: "processing", processed_by: userId, company_id: companyId })
      .select().single();
    if (runErr || !run) throw new Error(runErr?.message ?? "Failed to create run");

    // Fetch active employees SCOPED to caller's company
    const { data: employees } = await supabaseAdmin
      .from("employees").select("*")
      .eq("employment_status", "active")
      .eq("company_id", companyId);

    let totalGross = 0, totalDed = 0, totalNet = 0;
    const slips: any[] = [];

    // Sundays + company holidays are paid days, not LOP.
    const { data: holidaysData } = await supabaseAdmin
      .from("company_holidays").select("holiday_date").gte("holiday_date", start).lte("holiday_date", end);
    const holidaySet = new Set(((holidaysData ?? []) as { holiday_date: string }[]).map((h) => h.holiday_date));
    let weekendOrHoliday = 0;
    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(year, month - 1, d);
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (date.getDay() === 0 || holidaySet.has(iso)) weekendOrHoliday++;
    }
    const workingDays = Math.max(1, totalDays - weekendOrHoliday);

    for (const emp of employees ?? []) {
      const { data: att } = await supabaseAdmin
        .from("attendance").select("status,total_hours")
        .eq("employee_id", emp.id).gte("attendance_date", start).lte("attendance_date", end);
      const fullPresent = (att ?? []).filter((a) => a.status === "present").length;
      const halfPresent = (att ?? []).filter((a) => a.status === "half_day").length;
      const present = fullPresent + halfPresent * 0.5;
      const leaves = (att ?? []).filter((a) => a.status === "leave").length;
      // LOP = working days not covered by present/leave records (weekends & holidays excluded)
      const absent = Math.max(0, workingDays - present - leaves);
      const totalHours = (att ?? []).reduce((s, a) => s + Number(a.total_hours ?? 0), 0);
      const otHours = Math.max(0, totalHours - fullPresent * 8 - halfPresent * 4);

      const basic = Number(emp.basic_monthly ?? 0);
      const hra = Number(emp.hra_monthly ?? 0);
      const allow = Number(emp.allowances_monthly ?? 0);
      const monthlyCTC = basic + hra + allow;
      const dayRate = monthlyCTC / totalDays;
      const lopDeduction = absent * dayRate;
      const adjustedGross = Math.max(0, monthlyCTC - lopDeduction);
      const overtime = (basic / (workingDays * 8)) * otHours * 1.5;
      const reimbursements = 0;
      const gross = adjustedGross + overtime + reimbursements;

      const pf = Math.round(basic * PF_RATE);
      const esi = gross <= ESI_LIMIT ? Math.round(gross * ESI_EMP_RATE) : 0;
      const pt = monthlyCTC > 15000 ? PT_FLAT : 0;

      // ── Income tax (TDS) ──────────────────────────────────────────────
      // 1) Project annual gross from this month's gross (×12 baseline).
      // 2) Pull employee's tax declaration for the FY (Apr-Mar). New regime is default.
      // 3) Subtract YTD TDS already deducted; spread balance over remaining months.
      const fyStart = data.month >= 4 ? data.year : data.year - 1;
      const annualGross = Math.round(gross * 12);
      const { data: decl } = await supabaseAdmin
        .from("tax_declarations")
        .select("regime,section_80c,section_80d,hra_rent_paid,home_loan_interest,other_deductions")
        .eq("employee_id", emp.id).eq("fy_start", fyStart).maybeSingle();
      const regime: Regime = (decl?.regime as Regime) ?? "new";
      const tax = computeTax({
        regime, annualGross,
        section_80c: Number(decl?.section_80c ?? 0),
        section_80d: Number(decl?.section_80d ?? 0),
        hra_exemption: Number(decl?.hra_rent_paid ?? 0),
        home_loan_interest: Number(decl?.home_loan_interest ?? 0),
        other_deductions: Number(decl?.other_deductions ?? 0),
      });

      // YTD TDS already deducted in this FY for this employee
      const fyEndYear = fyStart + 1;
      const { data: ytdRows } = await supabaseAdmin
        .from("payslips")
        .select("tds, payroll_runs!inner(period_year, period_month)")
        .eq("employee_id", emp.id);
      let ytdTds = 0;
      for (const row of (ytdRows ?? []) as any[]) {
        const py = row.payroll_runs?.period_year, pm = row.payroll_runs?.period_month;
        if (!py || !pm) continue;
        const inFY = (py === fyStart && pm >= 4) || (py === fyEndYear && pm <= 3);
        if (inFY) ytdTds += Number(row.tds ?? 0);
      }
      // Months remaining including current
      const monthsElapsed = data.year === fyStart ? data.month - 4 : (12 - 4) + data.month; // April=0
      const monthsRemaining = Math.max(1, 12 - monthsElapsed);
      const tds = Math.max(0, Math.round((tax.totalTax - ytdTds) / monthsRemaining));
      const otherDed = 0;
      const totalDeductions = pf + esi + pt + tds + otherDed;
      const netPay = Math.max(0, gross - totalDeductions);

      const ai = await aiExplain({
        employee: emp.full_name, code: emp.employee_code, designation: emp.designation,
        monthlyCTC, basic, hra, allowances: allow, days_worked: present, days_leave: leaves, days_absent: absent,
        overtime_hours: otHours, overtime, gross, pf, esi, pt, tds, total_deductions: totalDeductions, net_pay: netPay,
      });

      slips.push({
        payroll_run_id: run.id, employee_id: emp.id,
        days_worked: present, days_leave: leaves, days_absent: absent,
        basic: Math.round(basic), hra: Math.round(hra), allowances: Math.round(allow),
        overtime: Math.round(overtime), reimbursements,
        gross: Math.round(gross),
        pf, esi, pt, tds, other_deductions: otherDed,
        total_deductions: totalDeductions, net_pay: Math.round(netPay),
        ai_explanation: ai.explanation, ai_anomaly_flag: ai.anomaly, ai_anomaly_reason: ai.reason,
      });
      totalGross += gross; totalDed += totalDeductions; totalNet += netPay;
    }

    if (slips.length) {
      const { error: insErr } = await supabaseAdmin.from("payslips").insert(slips);
      if (insErr) throw new Error(insErr.message);
    }
    await supabaseAdmin.from("payroll_runs").update({
      status: "draft",
      total_gross: Math.round(totalGross),
      total_deductions: Math.round(totalDed),
      total_net: Math.round(totalNet),
    }).eq("id", run.id);

    return { run_id: run.id, employees_processed: slips.length, total_net: Math.round(totalNet) };
  });

export const approvePayroll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { run_id: string }) => { if (!d?.run_id) throw new Error("run_id required"); return d; })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = (roles ?? []).some((r) => ["super_admin", "admin", "accounts"].includes(r.role));
    if (!allowed) throw new Response("Forbidden", { status: 403 });
    const { error } = await supabaseAdmin.from("payroll_runs").update({ status: "approved", approved_by: userId }).eq("id", data.run_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
