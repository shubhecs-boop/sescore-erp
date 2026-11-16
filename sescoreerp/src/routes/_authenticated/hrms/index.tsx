import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Users, UserCheck, Calendar, Wallet, Award, MapPin, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/")({ component: HrHub });

function HrHub() {
  const todayISO = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(); monthStart.setDate(1);

  const { data: kpis } = useQuery({
    queryKey: ["hr-kpis"],
    queryFn: async () => {
      const [emps, active, onLeave, todayAtt, openLeave, payroll, appr] = await Promise.all([
        supabase.from("employees").select("id", { count: "exact", head: true }),
        supabase.from("employees").select("id", { count: "exact", head: true }).eq("employment_status", "active"),
        supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "approved").lte("start_date", todayISO).gte("end_date", todayISO),
        supabase.from("attendance").select("id", { count: "exact", head: true }).eq("attendance_date", todayISO),
        supabase.from("leave_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("payroll_runs").select("id,period_month,period_year,status").order("period_year", { ascending: false }).order("period_month", { ascending: false }).limit(1),
        supabase.from("appraisals").select("id", { count: "exact", head: true }).neq("status", "completed"),
      ]);
      return {
        total: emps.count ?? 0,
        active: active.count ?? 0,
        onLeaveToday: onLeave.count ?? 0,
        presentToday: todayAtt.count ?? 0,
        pendingLeaves: openLeave.count ?? 0,
        latestPayroll: (payroll.data ?? [])[0],
        openAppraisals: appr.count ?? 0,
      };
    },
  });

  const { data: byDept = [] } = useQuery({
    queryKey: ["hr-by-dept"],
    queryFn: async () => {
      const { data } = await supabase.from("employees").select("department").eq("employment_status", "active");
      const map = new Map<string, number>();
      for (const r of (data ?? []) as any[]) {
        const k = r.department ?? "Unassigned";
        map.set(k, (map.get(k) ?? 0) + 1);
      }
      return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
    },
  });

  return (
    <div>
      <PageHeader title="Human Resources" subtitle="Headcount, attendance, leave, payroll and appraisals — at a glance." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="Total employees" value={kpis?.total ?? "—"} icon={Users} to="/hrms/employees" />
        <Kpi label="Active" value={kpis?.active ?? "—"} icon={UserCheck} accent />
        <Kpi label="Present today" value={kpis?.presentToday ?? "—"} icon={MapPin} to="/hrms/attendance" />
        <Kpi label="On leave today" value={kpis?.onLeaveToday ?? "—"} icon={Calendar} to="/hrms/leave" />
        <Kpi label="Pending leave reqs" value={kpis?.pendingLeaves ?? "—"} icon={Calendar} to="/hrms/leave" warn={(kpis?.pendingLeaves ?? 0) > 0} />
        <Kpi
          label="Latest payroll"
          value={kpis?.latestPayroll ? `${kpis.latestPayroll.period_month}/${kpis.latestPayroll.period_year}` : "—"}
          sub={kpis?.latestPayroll?.status}
          icon={Wallet}
          to="/hrms/payroll"
        />
        <Kpi label="Open appraisals" value={kpis?.openAppraisals ?? "—"} icon={Award} to="/hrms/appraisals" />
      </div>

      <Card className="mb-6">
        <CardContent className="p-4">
          <h3 className="font-semibold mb-3">Headcount by department</h3>
          {byDept.length === 0 ? (
            <p className="text-sm text-muted-foreground">No employees yet.</p>
          ) : (
            <div className="space-y-2">
              {byDept.map(([dept, n]) => {
                const max = byDept[0]?.[1] ?? 1;
                const pct = (n / max) * 100;
                return (
                  <div key={dept} className="grid grid-cols-[140px_1fr_40px] items-center gap-2">
                    <span className="text-sm truncate">{dept}</span>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-mono text-right">{n}</span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
        <QuickCard to="/hrms/employees" icon={Users} title="Employees" desc="Master, lifecycle, CTC." />
        <QuickCard to="/hrms/attendance" icon={MapPin} title="Attendance" desc="Daily punches & GPS." />
        <QuickCard to="/hrms/leave" icon={Calendar} title="Leave" desc="Requests & balances." />
        <QuickCard to="/hrms/appraisals" icon={Award} title="Appraisals" desc="Cycles & ratings." />
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, icon: Icon, to, accent, warn }: any) {
  const inner = (
    <Card className={accent ? "border-primary/30 bg-primary/5" : warn ? "border-amber-500/40 bg-amber-500/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-2xl font-bold mt-0.5">{value}</div>
          {sub && <div className="text-[10px] uppercase text-muted-foreground mt-0.5">{sub}</div>}
        </div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}
function QuickCard({ to, icon: Icon, title, desc }: any) {
  return (
    <Link to={to}><Card className="hover:border-primary/40 h-full"><CardContent className="p-4 flex items-start gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary shrink-0"><Icon className="h-5 w-5" /></div>
      <div><div className="font-semibold flex items-center gap-1">{title}<ArrowRight className="h-3.5 w-3.5" /></div><p className="text-xs text-muted-foreground mt-1">{desc}</p></div>
    </CardContent></Card></Link>
  );
}
