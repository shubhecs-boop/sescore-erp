import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Download, FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { generatePayslipPdf } from "@/lib/payslip-pdf";

export const Route = createFileRoute("/_authenticated/hrms/my-payslips")({ component: MyPayslipsPage });

interface Slip {
  id: string; payroll_run_id: string; employee_id: string;
  basic: number; hra: number; allowances: number; overtime: number; reimbursements: number;
  gross: number; pf: number; esi: number; pt: number; tds: number; other_deductions: number;
  total_deductions: number; net_pay: number; days_worked: number; days_absent: number;
}
interface Run { id: string; period_year: number; period_month: number; status: string; }
interface Emp { id: string; full_name: string; employee_code: string; designation: string | null; department: string | null; pan: string | null; bank_account: string | null; ifsc: string | null; pf_number: string | null; }

const fmt = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN");
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "long" });

function MyPayslipsPage() {
  const { user } = useAuth();
  const [emp, setEmp] = useState<Emp | null>(null);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!user) return;
      setLoading(true);
      const { data: e } = await supabase.from("employees")
        .select("id, full_name, employee_code, designation, department, pan, bank_account, ifsc, pf_number")
        .eq("user_id", user.id).maybeSingle();
      if (!e) { setLoading(false); return; }
      setEmp(e as Emp);
      const { data: s } = await supabase.from("payslips").select("*").eq("employee_id", e.id);
      const list = (s ?? []) as Slip[];
      const runIds = [...new Set(list.map((x) => x.payroll_run_id))];
      let runMap: Record<string, Run> = {};
      if (runIds.length) {
        const { data: r } = await supabase.from("payroll_runs").select("*").in("id", runIds);
        (r ?? []).forEach((x: any) => { runMap[x.id] = x; });
      }
      list.sort((a, b) => {
        const ra = runMap[a.payroll_run_id], rb = runMap[b.payroll_run_id];
        if (!ra || !rb) return 0;
        return (rb.period_year - ra.period_year) || (rb.period_month - ra.period_month);
      });
      setRuns(runMap); setSlips(list); setLoading(false);
    })();
  }, [user?.id]);

  const downloadPdf = (s: Slip) => {
    const r = runs[s.payroll_run_id];
    if (!emp || !r) return;
    try {
      generatePayslipPdf({ slip: s, run: r, employee: emp });
      toast.success("Payslip downloaded");
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <ListPageShell title="My Payslips" subtitle="Download monthly payslips & view earnings history.">
      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : !emp ? <EmptyState title="No employee record" description="Your account isn't linked to an employee profile yet. Ask HR." />
        : slips.length === 0 ? <EmptyState icon={FileText} title="No payslips yet" description="Once HR runs payroll, your payslips appear here." />
        : (
          <div className="space-y-2">
            {slips.map((s) => {
              const r = runs[s.payroll_run_id];
              const paid = r?.status === "approved" || r?.status === "paid";
              return (
                <Card key={s.id} className="overflow-hidden">
                  <CardContent className="p-4 space-y-3">
                    {/* Top row: month + status + download */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-base truncate">{r ? `${monthName(r.period_month)} ${r.period_year}` : "—"}</p>
                        <p className="text-xs text-muted-foreground">Worked {s.days_worked}d · Absent {s.days_absent}d</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r && <Badge variant={paid ? "default" : "outline"} className="capitalize hidden sm:inline-flex">{r.status}</Badge>}
                        <Button size="sm" variant="outline" onClick={() => downloadPdf(s)}>
                          <Download className="h-3.5 w-3.5 sm:mr-1" /> <span className="hidden sm:inline">PDF</span>
                        </Button>
                      </div>
                    </div>

                    {/* Amounts: 3-up grid that stacks well on mobile */}
                    <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
                      <div className="rounded-md bg-muted/40 sm:bg-transparent p-2 sm:p-0">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Gross</p>
                        <p className="text-sm font-semibold tabular-nums">{fmt(s.gross)}</p>
                      </div>
                      <div className="rounded-md bg-muted/40 sm:bg-transparent p-2 sm:p-0">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Deductions</p>
                        <p className="text-sm font-semibold text-rose-600 tabular-nums">-{fmt(s.total_deductions)}</p>
                      </div>
                      <div className="rounded-md bg-primary/10 sm:bg-transparent p-2 sm:p-0">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Net pay</p>
                        <p className="text-base font-bold tabular-nums">{fmt(s.net_pay)}</p>
                      </div>
                    </div>
                    {r && <Badge variant={paid ? "default" : "outline"} className="capitalize sm:hidden w-fit">{r.status}</Badge>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
    </ListPageShell>
  );
}
