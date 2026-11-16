import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Play, CheckCircle2, AlertTriangle, ChevronRight, Wallet } from "lucide-react";
import { runPayroll, approvePayroll } from "@/lib/payroll.functions";
import { ExportMenu } from "@/components/export-menu";
import { exportPayrollRegister } from "@/lib/exporters/registers";

export const Route = createFileRoute("/_authenticated/hrms/payroll/")({ component: withRoleGate("/hrms/payroll", PayrollPage) });

interface Run { id: string; period_year: number; period_month: number; status: string; total_gross: number | null; total_deductions: number | null; total_net: number | null; created_at: string; }
interface Slip { id: string; employee_id: string; gross: number; total_deductions: number; net_pay: number; days_worked: number; days_absent: number; ai_explanation: string | null; ai_anomaly_flag: boolean | null; ai_anomaly_reason: string | null; basic: number; hra: number; allowances: number; overtime: number; pf: number; esi: number; pt: number; tds: number; }
interface Emp { id: string; full_name: string; employee_code: string; }

const fmt = (n: number | null | undefined) => "₹" + (Number(n ?? 0)).toLocaleString("en-IN");
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "long" });

function PayrollPage() {
  const { hasRole, isAdmin } = useAuth();
  const canRun = isAdmin || hasRole(["hr", "accounts"]);
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() === 0 ? 12 : now.getMonth());
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [emps, setEmps] = useState<Record<string, Emp>>({});
  const runFn = useServerFn(runPayroll);
  const approveFn = useServerFn(approvePayroll);

  const loadRuns = async () => {
    const { data } = await supabase.from("payroll_runs").select("*").order("period_year", { ascending: false }).order("period_month", { ascending: false });
    setRuns((data ?? []) as Run[]);
  };
  useEffect(() => { loadRuns(); }, []);

  const loadSlips = async (runId: string) => {
    setSelected(runId);
    const { data } = await supabase.from("payslips").select("*").eq("payroll_run_id", runId);
    const list = (data ?? []) as Slip[];
    setSlips(list);
    const ids = [...new Set(list.map((s) => s.employee_id))];
    if (ids.length) {
      const { data: e } = await supabase.from("employees").select("id,full_name,employee_code").in("id", ids);
      const map: Record<string, Emp> = {};
      (e ?? []).forEach((x: any) => { map[x.id] = x; });
      setEmps(map);
    }
  };

  const handleRun = async () => {
    setBusy(true);
    try {
      const res = await runFn({ data: { year, month } });
      toast.success(`Processed ${res.employees_processed} employees · Net ${fmt(res.total_net)}`);
      await loadRuns();
      loadSlips(res.run_id);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const handleApprove = async (id: string) => {
    const run = runs.find((r) => r.id === id);
    const label = run ? `${run.period_year}-${String(run.period_month).padStart(2, "0")}` : id.slice(0, 8);
    if (!window.confirm(
      `Approve payroll run ${label}?\n\nThis marks the run as APPROVED and is not reversible. ` +
      `Please confirm the period and net payable before continuing.`
    )) return;
    setBusy(true);
    try { await approveFn({ data: { run_id: id } }); toast.success("Approved"); loadRuns(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <ListPageShell title="AI Payroll" subtitle="Auto-calculate salaries from attendance, with AI explanations & anomaly detection.">
      {canRun && (
        <Card className="mb-4">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex gap-3">
              <div>
                <Label className="text-xs">Year</Label>
                <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" />
              </div>
              <div>
                <Label className="text-xs">Month</Label>
                <select className="block h-10 w-32 rounded-md border bg-background px-3 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
                </select>
              </div>
            </div>
            <Button onClick={handleRun} disabled={busy} className="sm:ml-auto">
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
              Run payroll
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid lg:grid-cols-[380px_1fr] gap-4">
        <div className="rounded-lg border bg-card divide-y max-h-[70vh] overflow-auto">
          {runs.length === 0 && <p className="p-6 text-sm text-muted-foreground text-center">No payroll runs yet.</p>}
          {runs.map((r) => (
            <button key={r.id} onClick={() => loadSlips(r.id)} className={`w-full text-left p-3 hover:bg-muted/50 flex items-center justify-between gap-2 ${selected === r.id ? "bg-muted/50" : ""}`}>
              <div>
                <p className="font-medium text-sm">{monthName(r.period_month)} {r.period_year}</p>
                <p className="text-xs text-muted-foreground">{fmt(r.total_net)} net · {new Date(r.created_at).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={r.status === "approved" ? "default" : r.status === "paid" ? "secondary" : "outline"} className="capitalize text-[10px]">{r.status}</Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </button>
          ))}
        </div>

        <div>
          {!selected ? (
            <Card><CardContent className="p-10 text-center text-sm text-muted-foreground"><Wallet className="h-8 w-8 mx-auto mb-2 opacity-50" />Select a run to view payslips</CardContent></Card>
          ) : (
            <>
              {(() => {
                const run = runs.find((r) => r.id === selected);
                if (!run) return null;
                const anomalies = slips.filter((s) => s.ai_anomaly_flag).length;
                return (
                  <Card className="mb-3">
                    <CardContent className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div><p className="text-xs text-muted-foreground">Gross</p><p className="text-lg font-bold">{fmt(run.total_gross)}</p></div>
                      <div><p className="text-xs text-muted-foreground">Deductions</p><p className="text-lg font-bold">{fmt(run.total_deductions)}</p></div>
                      <div><p className="text-xs text-muted-foreground">Net payable</p><p className="text-lg font-bold text-primary">{fmt(run.total_net)}</p></div>
                      <div className="flex items-center justify-end">
                        <ExportMenu
                          onPdf={() => exportPayrollRegister(run.id, "pdf")}
                          onExcel={() => exportPayrollRegister(run.id, "excel")}
                        />
                        {run.status === "draft" && canRun && <Button size="sm" onClick={() => handleApprove(run.id)} disabled={busy}><CheckCircle2 className="h-4 w-4 mr-1" />Approve</Button>}
                        {anomalies > 0 && <Badge variant="destructive" className="ml-2"><AlertTriangle className="h-3 w-3 mr-1" />{anomalies} anomaly</Badge>}
                      </div>
                    </CardContent>
                  </Card>
                );
              })()}
              <div className="space-y-2">
                {slips.map((s) => {
                  const e = emps[s.employee_id];
                  return (
                    <Card key={s.id} className={s.ai_anomaly_flag ? "border-destructive/40" : ""}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div>
                            <p className="font-semibold">{e?.full_name ?? "—"} <span className="text-xs text-muted-foreground font-normal">{e?.employee_code}</span></p>
                            <p className="text-xs text-muted-foreground">Worked {s.days_worked}d · Absent {s.days_absent}d</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">Net pay</p>
                            <p className="text-lg font-bold">{fmt(s.net_pay)}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
                          <div><span className="text-muted-foreground">Basic</span><p>{fmt(s.basic)}</p></div>
                          <div><span className="text-muted-foreground">HRA</span><p>{fmt(s.hra)}</p></div>
                          <div><span className="text-muted-foreground">Allow</span><p>{fmt(s.allowances)}</p></div>
                          <div><span className="text-muted-foreground">OT</span><p>{fmt(s.overtime)}</p></div>
                          <div><span className="text-muted-foreground">PF</span><p>-{fmt(s.pf)}</p></div>
                          <div><span className="text-muted-foreground">ESI</span><p>-{fmt(s.esi)}</p></div>
                          <div><span className="text-muted-foreground">PT</span><p>-{fmt(s.pt)}</p></div>
                          <div><span className="text-muted-foreground">TDS</span><p>-{fmt(s.tds)}</p></div>
                        </div>
                        {s.ai_explanation && (
                          <div className="mt-3 rounded-md bg-muted/50 p-3 text-xs">
                            <p className="font-medium mb-1 text-primary">AI explanation</p>
                            <p className="text-muted-foreground">{s.ai_explanation}</p>
                            {s.ai_anomaly_flag && <p className="mt-2 text-destructive flex items-start gap-1"><AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" /><span>Anomaly: {s.ai_anomaly_reason}</span></p>}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
                {slips.length === 0 && <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">No payslips in this run.</CardContent></Card>}
              </div>
            </>
          )}
        </div>
      </div>
    </ListPageShell>
  );
}
