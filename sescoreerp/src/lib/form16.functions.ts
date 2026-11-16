import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { computeTax, type Regime } from "@/lib/income-tax";

interface Form16Data {
  employee: {
    id: string;
    code: string;
    name: string;
    pan: string | null;
    designation: string | null;
    department: string | null;
    doj: string | null;
    address: string | null;
  };
  fy: { start: string; end: string; label: string };
  months: Array<{
    period: string;
    days_worked: number;
    basic: number;
    hra: number;
    allowances: number;
    overtime: number;
    reimbursements: number;
    gross: number;
    pf: number;
    esi: number;
    pt: number;
    tds: number;
    other_deductions: number;
    net_pay: number;
  }>;
  totals: {
    basic: number;
    hra: number;
    allowances: number;
    overtime: number;
    reimbursements: number;
    gross: number;
    pf: number;
    esi: number;
    pt: number;
    tds: number;
    other_deductions: number;
    net_pay: number;
  };
  tax: {
    regime: Regime;
    gross_salary: number;
    standard_deduction: number;
    professional_tax: number;
    section_80c: number; // PF u/s 80C (capped)
    section_80d: number;
    hra_exemption: number;
    home_loan_interest: number;
    other_deductions: number;
    chapter_via_total: number;
    taxable_income: number;
    slab_tax: number;
    rebate_87a: number;
    surcharge: number;
    cess: number;
    total_tax_liability: number;
    tax_deducted: number;
    balance_payable: number;
  };
  employer: {
    name: string;
    address: string;
    tan: string;
    pan: string;
  };
}

const EMPLOYER = {
  name: "SES Project ERP Pvt. Ltd.",
  address: "Registered Office, India",
  tan: "TANXXXXX0X",
  pan: "AAACSXXXXX",
};

function fyRange(fyStart: number) {
  // FY Apr fyStart to Mar fyStart+1
  return {
    startDate: `${fyStart}-04-01`,
    endDate: `${fyStart + 1}-03-31`,
    label: `FY ${fyStart}-${String(fyStart + 1).slice(-2)} (AY ${fyStart + 1}-${String(fyStart + 2).slice(-2)})`,
  };
}

export const getForm16 = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ employeeId: z.string().uuid(), fyStart: z.number().int().min(2000).max(2100) }).parse)
  .handler(async ({ data, context }): Promise<Form16Data> => {
    const { supabase } = context;
    const { startDate, endDate, label } = fyRange(data.fyStart);

    const { data: emp, error: empErr } = await supabase
      .from("employees")
      .select("id, employee_code, full_name, pan, designation, department, date_of_joining, address")
      .eq("id", data.employeeId)
      .single();
    if (empErr || !emp) throw new Error(empErr?.message || "Employee not found");

    // Pull approved payroll runs in FY range
    const { data: runs, error: runsErr } = await supabase
      .from("payroll_runs")
      .select("id, period_year, period_month, status")
      .eq("status", "approved")
      .gte("period_year", data.fyStart)
      .lte("period_year", data.fyStart + 1);
    if (runsErr) throw new Error(runsErr.message);

    const inFY = (runs || []).filter((r) => {
      const d = new Date(r.period_year, r.period_month - 1, 1);
      return d >= new Date(startDate) && d <= new Date(endDate);
    });

    const runIds = inFY.map((r) => r.id);
    const { data: slips } = runIds.length
      ? await supabase
          .from("payslips")
          .select("*")
          .eq("employee_id", data.employeeId)
          .in("payroll_run_id", runIds)
      : { data: [] as any[] };

    const runMap = new Map(inFY.map((r) => [r.id, r]));
    const months = (slips || [])
      .map((s) => {
        const r = runMap.get(s.payroll_run_id)!;
        return {
          period: `${String(r.period_month).padStart(2, "0")}/${r.period_year}`,
          sortKey: r.period_year * 100 + r.period_month,
          days_worked: Number(s.days_worked || 0),
          basic: Number(s.basic || 0),
          hra: Number(s.hra || 0),
          allowances: Number(s.allowances || 0),
          overtime: Number(s.overtime || 0),
          reimbursements: Number(s.reimbursements || 0),
          gross: Number(s.gross || 0),
          pf: Number(s.pf || 0),
          esi: Number(s.esi || 0),
          pt: Number(s.pt || 0),
          tds: Number(s.tds || 0),
          other_deductions: Number(s.other_deductions || 0),
          net_pay: Number(s.net_pay || 0),
        };
      })
      .sort((a, b) => a.sortKey - b.sortKey)
      .map(({ sortKey, ...m }) => m);

    const totals = months.reduce(
      (acc, m) => {
        for (const k of ["basic","hra","allowances","overtime","reimbursements","gross","pf","esi","pt","tds","other_deductions","net_pay"] as const) {
          (acc as any)[k] += m[k];
        }
        return acc;
      },
      { basic: 0, hra: 0, allowances: 0, overtime: 0, reimbursements: 0, gross: 0, pf: 0, esi: 0, pt: 0, tds: 0, other_deductions: 0, net_pay: 0 }
    );

    // Pull tax declaration for FY (regime + 80C / 80D / HRA / home loan / other)
    const { data: decl } = await supabase
      .from("tax_declarations")
      .select("regime, section_80c, section_80d, hra_rent_paid, home_loan_interest, other_deductions")
      .eq("employee_id", data.employeeId)
      .eq("fy_start", data.fyStart)
      .maybeSingle();

    const regime: Regime = (decl?.regime === "old" ? "old" : "new");
    const declared80c = Number(decl?.section_80c || 0);
    const section_80c = Math.min(150000, Math.max(Number(totals.pf || 0), declared80c));
    const section_80d = Math.min(25000, Number(decl?.section_80d || 0));
    const home_loan_interest = Math.min(200000, Number(decl?.home_loan_interest || 0));
    const hra_exemption = Math.max(0, Number(decl?.hra_rent_paid || 0));
    const other_deductions = Math.max(0, Number(decl?.other_deductions || 0));

    const breakdown = computeTax({
      regime,
      annualGross: totals.gross,
      section_80c,
      section_80d,
      hra_exemption,
      home_loan_interest,
      other_deductions: other_deductions + Number(totals.pt || 0), // PT is allowed in both regimes via salary head
    });

    const chapter_via_total = regime === "old"
      ? section_80c + section_80d + hra_exemption + home_loan_interest + other_deductions
      : 0;

    return {
      employee: {
        id: emp.id,
        code: emp.employee_code,
        name: emp.full_name,
        pan: emp.pan,
        designation: emp.designation,
        department: emp.department,
        doj: emp.date_of_joining,
        address: emp.address,
      },
      fy: { start: startDate, end: endDate, label },
      months,
      totals,
      tax: {
        regime,
        gross_salary: totals.gross,
        standard_deduction: breakdown.standardDeduction,
        professional_tax: totals.pt,
        section_80c: regime === "old" ? section_80c : 0,
        section_80d: regime === "old" ? section_80d : 0,
        hra_exemption: regime === "old" ? hra_exemption : 0,
        home_loan_interest: regime === "old" ? home_loan_interest : 0,
        other_deductions: regime === "old" ? other_deductions : 0,
        chapter_via_total,
        taxable_income: breakdown.taxableIncome,
        slab_tax: breakdown.slabTax,
        rebate_87a: breakdown.rebate87A,
        surcharge: breakdown.surcharge,
        cess: breakdown.cess,
        total_tax_liability: breakdown.totalTax,
        tax_deducted: totals.tds,
        balance_payable: Math.max(0, breakdown.totalTax - totals.tds),
      },
      employer: EMPLOYER,
    };
  });

export const listForm16Employees = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ fyStart: z.number().int() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { startDate, endDate } = fyRange(data.fyStart);

    const { data: runs } = await supabase
      .from("payroll_runs")
      .select("id, period_year, period_month, status")
      .eq("status", "approved");
    const inFY = (runs || []).filter((r) => {
      const d = new Date(r.period_year, r.period_month - 1, 1);
      return d >= new Date(startDate) && d <= new Date(endDate);
    });
    const runIds = inFY.map((r) => r.id);
    if (!runIds.length) return { employees: [], runs: 0 };

    const { data: slips } = await supabase
      .from("payslips")
      .select("employee_id, gross, tds, employees(id, employee_code, full_name, pan, designation)")
      .in("payroll_run_id", runIds);

    const map = new Map<string, { id: string; code: string; name: string; pan: string | null; designation: string | null; gross: number; tds: number; months: number }>();
    for (const s of (slips || []) as any[]) {
      const e = s.employees;
      if (!e) continue;
      const cur = map.get(e.id) || { id: e.id, code: e.employee_code, name: e.full_name, pan: e.pan, designation: e.designation, gross: 0, tds: 0, months: 0 };
      cur.gross += Number(s.gross || 0);
      cur.tds += Number(s.tds || 0);
      cur.months += 1;
      map.set(e.id, cur);
    }
    return { employees: Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)), runs: runIds.length };
  });
