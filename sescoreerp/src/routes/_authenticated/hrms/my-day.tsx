import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2, Clock, Calendar, Wallet, MapPin, FileText, ScrollText,
  ArrowRight, CheckCircle2, AlertCircle, Sun,
} from "lucide-react";
import { format } from "date-fns";
import { MyTasksCard } from "@/components/hrms/my-tasks";

export const Route = createFileRoute("/_authenticated/hrms/my-day")({ component: MyDayPage });

const fmtTime = (t: string | null) =>
  t ? new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
const fmtMoney = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN");
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "short" });

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function MyDayPage() {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [emp, setEmp] = useState<any>(null);
  const [today, setToday] = useState<any>(null);
  const [leaveToday, setLeaveToday] = useState<any>(null);
  const [upcomingLeave, setUpcomingLeave] = useState<any[]>([]);
  const [latestSlip, setLatestSlip] = useState<any>(null);
  const [latestRun, setLatestRun] = useState<any>(null);
  
  const [openRfi, setOpenRfi] = useState<any[]>([]);
  const [holiday, setHoliday] = useState<any>(null);

  const todayISO = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    (async () => {
      if (!user) return;
      setLoading(true);
      const { data: e } = await supabase
        .from("employees")
        .select("id, full_name, employee_code, designation, department")
        .eq("user_id", user.id).maybeSingle();
      setEmp(e);
      const empId = e?.id;

      const [att, lToday, lUp, slip, rfi, hol] = await Promise.all([
        empId ? supabase.from("attendance").select("*").eq("employee_id", empId).eq("attendance_date", todayISO).maybeSingle() : Promise.resolve({ data: null }),
        empId ? supabase.from("leave_requests").select("*").eq("employee_id", empId).lte("start_date", todayISO).gte("end_date", todayISO).eq("status", "approved").maybeSingle() : Promise.resolve({ data: null }),
        empId ? supabase.from("leave_requests").select("*").eq("employee_id", empId).gt("start_date", todayISO).order("start_date").limit(3) : Promise.resolve({ data: [] }),
        empId ? supabase.from("payslips").select("*").eq("employee_id", empId).limit(50) : Promise.resolve({ data: [] }),
        supabase.from("rfis").select("id, rfi_no, subject, status, created_at").eq("raised_by", user.id).neq("status", "closed").order("created_at", { ascending: false }).limit(3),
        supabase.from("company_holidays").select("*").eq("holiday_date", todayISO).maybeSingle(),
      ]);

      setToday(att.data);
      setLeaveToday(lToday.data);
      setUpcomingLeave((lUp.data ?? []) as any[]);
      setHoliday(hol.data);

      const slips = (slip.data ?? []) as any[];
      if (slips.length) {
        const runIds = [...new Set(slips.map((s) => s.payroll_run_id))];
        const { data: runs } = await supabase.from("payroll_runs").select("*").in("id", runIds);
        const runMap = new Map((runs ?? []).map((r: any) => [r.id, r]));
        slips.sort((a, b) => {
          const ra = runMap.get(a.payroll_run_id), rb = runMap.get(b.payroll_run_id);
          if (!ra || !rb) return 0;
          return (rb.period_year - ra.period_year) || (rb.period_month - ra.period_month);
        });
        setLatestSlip(slips[0]);
        setLatestRun(runMap.get(slips[0].payroll_run_id));
      }

      setOpenRfi((rfi.data ?? []) as any[]);
      setLoading(false);
    })();
  }, [user?.id, todayISO]);

  if (loading) {
    return <div className="min-h-[40vh] grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const punchState = leaveToday
    ? { kind: "leave" as const, label: `On ${leaveToday.leave_type.replace("_", " ")} leave today` }
    : holiday
    ? { kind: "holiday" as const, label: holiday.name }
    : !today?.check_in
    ? { kind: "not_started" as const, label: "Not checked in yet" }
    : !today?.check_out
    ? { kind: "in" as const, label: `Checked in at ${fmtTime(today.check_in)}` }
    : { kind: "done" as const, label: `Day complete · ${today.total_hours ?? 0} hrs` };

  const stateBg: Record<string, string> = {
    leave: "from-violet-500/15 to-violet-500/0",
    holiday: "from-rose-500/15 to-rose-500/0",
    not_started: "from-amber-500/15 to-amber-500/0",
    in: "from-emerald-500/15 to-emerald-500/0",
    done: "from-sky-500/15 to-sky-500/0",
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Hero */}
      <Card className={`bg-gradient-to-br ${stateBg[punchState.kind]} border-none shadow-sm`}>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5" /> {format(new Date(), "EEEE, dd MMMM yyyy")}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold">
                {greeting()}, {profile?.full_name?.split(" ")[0] ?? "there"} 👋
              </h1>
              <p className="text-sm text-foreground/80">{punchState.label}</p>
              {emp && (
                <p className="text-xs text-muted-foreground">
                  {emp.designation ?? "Staff"} · {emp.department ?? "—"} · #{emp.employee_code}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {punchState.kind === "not_started" && (
                <Button asChild><Link to="/hrms/attendance">Check in <ArrowRight className="h-4 w-4 ml-1" /></Link></Button>
              )}
              {punchState.kind === "in" && (
                <Button asChild variant="secondary"><Link to="/hrms/attendance">Check out <ArrowRight className="h-4 w-4 ml-1" /></Link></Button>
              )}
              {punchState.kind === "done" && (
                <Badge variant="secondary" className="gap-1 self-center"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> All set</Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick stats grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          icon={Clock} label="Hours today"
          value={today?.total_hours ? `${today.total_hours}h` : today?.check_in ? "live" : "—"}
          to="/hrms/attendance"
        />
        <StatCard
          icon={Calendar} label="Upcoming leave"
          value={upcomingLeave[0] ? format(new Date(upcomingLeave[0].start_date), "dd MMM") : "—"}
          sub={upcomingLeave[0]?.leave_type?.replace("_", " ")}
          to="/hrms/leave"
        />
        <StatCard
          icon={Wallet} label="Last payslip"
          value={latestRun ? `${monthName(latestRun.period_month)} ${latestRun.period_year}` : "—"}
          sub={latestSlip ? fmtMoney(latestSlip.net_pay) : undefined}
          to="/hrms/my-payslips"
        />
        <StatCard
          icon={FileText} label="Open RFIs"
          value={openRfi.length || "—"}
          sub={openRfi.length ? "awaiting reply" : "all clear"}
          to="/field/rfis"
        />
      </div>

      {/* Two-column on desktop */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Today snapshot */}
        <Card className="lg:col-span-2">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <h2 className="font-semibold flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> Today</h2>
            {leaveToday ? (
              <div className="rounded-md border border-violet-200 bg-violet-50 dark:bg-violet-500/10 p-3 text-sm text-violet-900 dark:text-violet-200">
                You're on <strong className="capitalize">{leaveToday.leave_type.replace("_", " ")}</strong> leave today. Enjoy!
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 text-center">
                <Mini label="Check-in" value={fmtTime(today?.check_in)} />
                <Mini label="Check-out" value={fmtTime(today?.check_out)} />
                <Mini label="Hours" value={today?.total_hours ? `${today.total_hours}` : "—"} />
              </div>
            )}
            {openRfi.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> Open RFIs</p>
                <div className="space-y-1">
                  {openRfi.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 text-xs border rounded-md px-2.5 py-1.5">
                      <span className="font-mono text-[11px] truncate">{r.rfi_no}</span>
                      <span className="flex-1 truncate text-muted-foreground">{r.subject}</span>
                      <Badge variant="outline" className="capitalize text-[10px] shrink-0">{r.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick actions */}
        <Card>
          <CardContent className="p-4 sm:p-5 space-y-2">
            <h2 className="font-semibold mb-1">Quick actions</h2>
            <Action to="/hrms/attendance" icon={MapPin} label="Mark attendance" />
            <Action to="/hrms/leave" icon={Calendar} label="Apply for leave" />
            <Action to="/dsr/offline" icon={ScrollText} label="Submit site report" />
            <Action to="/field/rfis" icon={FileText} label="Raise an RFI" />
            <Action to="/hrms/my-payslips" icon={Wallet} label="View payslips" />
            <Action to="/hrms/income-tax" icon={Wallet} label="Tax & salary" />
          </CardContent>
        </Card>
      </div>

      {user && <MyTasksCard userId={user.id} employeeId={emp?.id ?? null} />}

      {upcomingLeave.length > 0 && (
        <Card>
          <CardContent className="p-4 sm:p-5">
            <h2 className="font-semibold mb-3 flex items-center gap-2"><Calendar className="h-4 w-4 text-primary" /> Upcoming leave</h2>
            <div className="space-y-2">
              {upcomingLeave.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 text-sm border rounded-md px-3 py-2">
                  <div>
                    <span className="capitalize font-medium">{l.leave_type.replace("_", " ")}</span>
                    <span className="text-muted-foreground ml-2 text-xs">
                      {format(new Date(l.start_date), "dd MMM")} → {format(new Date(l.end_date), "dd MMM yyyy")}
                    </span>
                  </div>
                  <Badge variant={l.status === "approved" ? "default" : l.status === "rejected" ? "destructive" : "secondary"} className="capitalize">{l.status}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {!emp && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="p-4 text-sm text-amber-900 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            Your account isn't linked to an employee profile yet. Ask HR to add you to see attendance, leave and payslips here.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub, to }: any) {
  const inner = (
    <Card className="hover:border-primary/40 transition-colors h-full">
      <CardContent className="p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="mt-1 text-xl sm:text-2xl font-bold leading-tight">{value}</div>
        {sub && <div className="text-[11px] text-muted-foreground mt-0.5 truncate capitalize">{sub}</div>}
      </CardContent>
    </Card>
  );
  return to ? <Link to={to}>{inner}</Link> : inner;
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/20 p-2">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-sm sm:text-base font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Action({ to, icon: Icon, label }: any) {
  return (
    <Link to={to} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border hover:bg-accent text-sm transition-colors">
      <span className="flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" /> {label}</span>
      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
    </Link>
  );
}
