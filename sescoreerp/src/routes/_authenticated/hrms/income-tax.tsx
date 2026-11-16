import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { Loader2, Calculator, FileText, TrendingDown, Sparkles } from "lucide-react";
import { computeTax, compareRegimes, type Regime } from "@/lib/income-tax";

export const Route = createFileRoute("/_authenticated/hrms/income-tax")({ component: IncomeTaxPage });

const fmt = (n: number) => "₹" + Math.round(Number(n ?? 0)).toLocaleString("en-IN");
function defaultFY() { const n = new Date(); return n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; }

interface Emp {
  id: string; full_name: string; employee_code: string; designation: string | null;
  basic_monthly: number | null; hra_monthly: number | null; allowances_monthly: number | null;
  ctc_annual: number | null; pan: string | null;
}
interface Decl {
  regime: Regime; section_80c: number; section_80d: number;
  hra_rent_paid: number; home_loan_interest: number; other_deductions: number; status: string;
}
interface SlipLite { tds: number; gross: number; period_year: number; period_month: number; }

function IncomeTaxPage() {
  const { user } = useAuth();
  const [emp, setEmp] = useState<Emp | null>(null);
  const [decl, setDecl] = useState<Decl | null>(null);
  const [slips, setSlips] = useState<SlipLite[]>([]);
  const [loading, setLoading] = useState(true);
  const fy = defaultFY();

  useEffect(() => {
    (async () => {
      if (!user) return;
      const { data: e } = await supabase.from("employees")
        .select("id,full_name,employee_code,designation,basic_monthly,hra_monthly,allowances_monthly,ctc_annual,pan")
        .eq("user_id", user.id).maybeSingle();
      if (!e) { setLoading(false); return; }
      setEmp(e as Emp);

      const [{ data: d }, { data: ps }] = await Promise.all([
        supabase.from("tax_declarations")
          .select("regime,section_80c,section_80d,hra_rent_paid,home_loan_interest,other_deductions,status")
          .eq("employee_id", e.id).eq("fy_start", fy).maybeSingle(),
        supabase.from("payslips")
          .select("tds,gross,payroll_runs!inner(period_year,period_month)")
          .eq("employee_id", e.id),
      ]);
      setDecl((d as Decl | null) ?? null);
      const flat = ((ps ?? []) as any[]).map((r) => ({
        tds: Number(r.tds ?? 0), gross: Number(r.gross ?? 0),
        period_year: r.payroll_runs?.period_year, period_month: r.payroll_runs?.period_month,
      })).filter((r) => r.period_year);
      setSlips(flat);
      setLoading(false);
    })();
  }, [user?.id, fy]);

  const inFY = (y: number, m: number) => (y === fy && m >= 4) || (y === fy + 1 && m <= 3);
  const fySlips = useMemo(() => slips.filter((s) => inFY(s.period_year, s.period_month)), [slips, fy]);
  const ytdTds = useMemo(() => fySlips.reduce((s, x) => s + x.tds, 0), [fySlips]);
  const ytdGross = useMemo(() => fySlips.reduce((s, x) => s + x.gross, 0), [fySlips]);

  const monthlyCTC = (emp?.basic_monthly ?? 0) + (emp?.hra_monthly ?? 0) + (emp?.allowances_monthly ?? 0);
  const annualGross = monthlyCTC * 12;

  const comparison = useMemo(() => {
    if (!annualGross) return null;
    return compareRegimes({
      annualGross,
      section_80c: decl?.section_80c ?? 0,
      section_80d: decl?.section_80d ?? 0,
      hra_exemption: decl?.hra_rent_paid ?? 0,
      home_loan_interest: decl?.home_loan_interest ?? 0,
      other_deductions: decl?.other_deductions ?? 0,
    });
  }, [annualGross, decl]);

  const activeRegime: Regime = decl?.regime ?? "new";
  const activeTax = comparison ? comparison[activeRegime] : null;

  if (loading) return (
    <ListPageShell title="Income Tax & Salary" subtitle="Loading…">
      <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
    </ListPageShell>
  );
  if (!emp) return (
    <ListPageShell title="Income Tax & Salary" subtitle="Not linked">
      <Card><CardContent className="p-6 text-sm text-muted-foreground">Your account isn't linked to an employee profile yet. Ask HR.</CardContent></Card>
    </ListPageShell>
  );

  return (
    <ListPageShell
      title="Income Tax & Salary"
      subtitle={`Salary structure, monthly TDS and projected income tax for FY ${fy}-${String(fy + 1).slice(2)}.`}
    >
      {/* Salary structure */}
      <Card className="mb-4">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-medium flex items-center gap-2"><Calculator className="h-4 w-4 text-primary" /> Salary Structure</h2>
            <Badge variant="outline">{emp.designation ?? "—"}</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <Stat label="Basic / mo" value={fmt(emp.basic_monthly ?? 0)} />
            <Stat label="HRA / mo" value={fmt(emp.hra_monthly ?? 0)} />
            <Stat label="Allowances / mo" value={fmt(emp.allowances_monthly ?? 0)} />
            <Stat label="Monthly CTC" value={fmt(monthlyCTC)} highlight />
            <Stat label="Annual gross (×12)" value={fmt(annualGross)} />
            <Stat label="CTC declared" value={fmt(emp.ctc_annual ?? 0)} />
            <Stat label="PAN" value={emp.pan ?? "—"} mono />
          </div>
        </CardContent>
      </Card>

      {/* YTD */}
      <div className="grid sm:grid-cols-3 gap-3 mb-4">
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">YTD gross paid (this FY)</div>
          <div className="text-xl font-semibold mt-1">{fmt(ytdGross)}</div>
          <div className="text-xs text-muted-foreground">{fySlips.length} payslip(s)</div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">YTD TDS deducted</div>
          <div className="text-xl font-semibold mt-1">{fmt(ytdTds)}</div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">Projected annual TDS</div>
          <div className="text-xl font-semibold mt-1">{fmt(activeTax?.totalTax ?? 0)}</div>
          <div className="text-xs text-muted-foreground">≈ {fmt((activeTax?.monthlyTDS ?? 0))} / month</div>
        </CardContent></Card>
      </div>

      {/* Regime comparison */}
      {comparison && (
        <Card className="mb-4">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-medium flex items-center gap-2"><TrendingDown className="h-4 w-4 text-emerald-500" /> Regime Comparison (FY {fy}-{String(fy + 1).slice(2)})</h2>
              <Badge variant="secondary" className="gap-1"><Sparkles className="h-3 w-3" /> Recommended: {comparison.recommended.toUpperCase()}</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {(["new", "old"] as const).map((r) => {
                const t = comparison[r];
                const isActive = r === activeRegime;
                return (
                  <div key={r} className={`rounded-lg border p-4 space-y-1.5 ${isActive ? "border-primary bg-primary/5" : ""}`}>
                    <div className="flex items-center justify-between">
                      <div className="font-medium capitalize">{r} regime {isActive && <Badge variant="default" className="ml-1 text-[10px]">selected</Badge>}</div>
                      <div className="text-xs text-muted-foreground">{r === "new" ? "Std ded ₹75K" : "Std ded ₹50K + Ch VI-A"}</div>
                    </div>
                    <Row k="Annual gross" v={fmt(t.annualGross)} />
                    <Row k="Standard deduction" v={"− " + fmt(t.standardDeduction)} />
                    {r === "old" && <Row k="Chapter VI-A" v={"− " + fmt(t.chapterVIA)} />}
                    <Row k="Taxable income" v={fmt(t.taxableIncome)} bold />
                    <Row k="Tax at slabs" v={fmt(t.slabTax)} />
                    {t.rebate87A > 0 && <Row k="Rebate 87A" v={"− " + fmt(t.rebate87A)} />}
                    {t.surcharge > 0 && <Row k="Surcharge" v={"+ " + fmt(t.surcharge)} />}
                    <Row k="Health & education cess (4%)" v={"+ " + fmt(t.cess)} />
                    <div className="border-t mt-2 pt-2 flex justify-between text-sm font-semibold">
                      <span>Total annual tax</span><span>{fmt(t.totalTax)}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">≈ {fmt(t.monthlyTDS)} / month</div>
                  </div>
                );
              })}
            </div>
            <div className="rounded-md bg-muted/50 p-3 text-xs">
              {comparison.recommended === activeRegime
                ? <span className="text-emerald-600">✓ You're already on the optimal regime for your declared deductions.</span>
                : <span className="text-amber-600">💡 Switching to <strong>{comparison.recommended.toUpperCase()}</strong> regime would save approximately {fmt(Math.abs(comparison.old.totalTax - comparison.new.totalTax))} for the year.</span>}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Declarations CTA */}
      <Card className="mb-4">
        <CardContent className="p-4 flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="font-medium text-sm">Tax Declarations</div>
            <div className="text-xs text-muted-foreground">
              Status: <Badge variant={decl?.status === "verified" ? "default" : decl?.status === "submitted" ? "secondary" : "outline"} className="ml-1 capitalize">{decl?.status ?? "not started"}</Badge>
              {" · Regime: "}<span className="font-mono">{activeRegime}</span>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/hrms/tax-declarations">{decl ? "Update declaration" : "Declare investments"}</Link>
          </Button>
        </CardContent>
      </Card>

      {/* Quick links */}
      <div className="grid sm:grid-cols-2 gap-3">
        <Link to="/hrms/my-payslips" className="rounded-lg border bg-card p-4 hover:bg-accent transition-colors">
          <div className="font-medium text-sm flex items-center gap-2"><FileText className="h-4 w-4" /> My Payslips</div>
          <div className="text-xs text-muted-foreground mt-1">Download monthly salary slips with TDS breakdown.</div>
        </Link>
        <Link to="/hrms/form16" className="rounded-lg border bg-card p-4 hover:bg-accent transition-colors">
          <div className="font-medium text-sm flex items-center gap-2"><FileText className="h-4 w-4" /> Form 16 / TDS Certificate</div>
          <div className="text-xs text-muted-foreground mt-1">Annual TDS certificate at year-end.</div>
        </Link>
      </div>
    </ListPageShell>
  );
}

function Stat({ label, value, highlight, mono }: { label: string; value: string; highlight?: boolean; mono?: boolean }) {
  return (
    <div className={`rounded-md border p-2.5 ${highlight ? "bg-primary/5 border-primary/40" : ""}`}>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`mt-0.5 font-semibold ${mono ? "font-mono text-xs" : "text-sm"}`}>{value}</div>
    </div>
  );
}
function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between text-xs ${bold ? "font-medium" : ""}`}>
      <span className="text-muted-foreground">{k}</span><span>{v}</span>
    </div>
  );
}
