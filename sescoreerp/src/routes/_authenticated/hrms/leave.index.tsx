import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { applyLeave, decideLeave, seedAllBalances } from "@/lib/leave.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Check, X, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { format, eachDayOfInterval, startOfMonth, endOfMonth, startOfWeek, endOfWeek, isSameMonth, isSameDay, addMonths, subMonths, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/leave/")({
  component: LeavePage,
});

const TYPES = ["casual", "sick", "earned", "unpaid", "comp_off", "maternity", "paternity"] as const;

function LeavePage() {
  const { roles, user } = useAuth();
  const isPriv = roles.some((r) => ["super_admin", "admin", "hr", "project_manager"].includes(r));
  const isHr = roles.some((r) => ["super_admin", "admin", "hr"].includes(r));
  const apply = useServerFn(applyLeave);
  const decide = useServerFn(decideLeave);
  const seed = useServerFn(seedAllBalances);

  const [me, setMe] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState<any>({ leave_type: "casual" });
  const year = new Date().getFullYear();

  async function load() {
    const { data: e } = await supabase.from("employees").select("id,full_name,employee_code,user_id");
    setEmployees(e ?? []);
    const mine = (e ?? []).find((x) => x.user_id === user?.id);
    setMe(mine);

    const reqQ = supabase.from("leave_requests").select("*").order("created_at", { ascending: false });
    const { data: r } = isPriv ? await reqQ : await reqQ.eq("employee_id", mine?.id ?? "");
    setRequests(r ?? []);

    const balQ = supabase.from("leave_balances").select("*").eq("year", year);
    const { data: b } = isPriv ? await balQ : await balQ.eq("employee_id", mine?.id ?? "");
    setBalances(b ?? []);

    const { data: h } = await supabase.from("company_holidays").select("*").order("holiday_date");
    setHolidays(h ?? []);
  }
  useEffect(() => { if (user) load(); }, [user, isPriv]);

  async function submit() {
    const empId = isPriv && f.employee_id ? f.employee_id : me?.id;
    if (!empId) return toast.error("No employee linked");
    if (!f.start_date || !f.end_date) return toast.error("Select dates");
    try {
      await apply({ data: { employee_id: empId, leave_type: f.leave_type, start_date: f.start_date, end_date: f.end_date, reason: f.reason, override_nonworking: !!f.override_nonworking, start_half_period: f.start_half_period || null, end_half_period: f.end_half_period || null } });
      toast.success("Leave applied");
      setShowForm(false); setF({ leave_type: "casual" }); load();
    } catch (e: any) { toast.error(e.message); }
  }

  async function act(id: string, decision: "approved" | "rejected") {
    try {
      await decide({ data: { leave_id: id, decision } });
      toast.success(decision); load();
    } catch (e: any) { toast.error(e.message); }
  }

  async function seedYear() {
    try { const r = await seed({ data: { year } }); toast.success(`Seeded balances for ${r.seeded} employees`); load(); }
    catch (e: any) { toast.error(e.message); }
  }

  const myBalances = useMemo(() => {
    const empId = me?.id;
    const rows = TYPES.map((t) => {
      const b = balances.find((x) => x.employee_id === empId && x.leave_type === t);
      const allocated = Number(b?.allocated ?? 0);
      const cf = Number(b?.carried_forward ?? 0);
      const used = Number(b?.used ?? 0);
      return { type: t, allocated, cf, used, available: allocated + cf - used };
    });
    return rows;
  }, [balances, me]);

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const pending = requests.filter((r) => r.status === "pending");

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Leave Management</h1>
          <p className="text-sm text-muted-foreground">Apply, approve, and track leave balances. Approved leaves auto-flow into payroll attendance.</p>
        </div>
        <div className="flex gap-2">
          {isHr && <Button size="sm" variant="outline" onClick={seedYear}><RefreshCw className="h-4 w-4 mr-1" />Seed {year} balances</Button>}
          <Button size="sm" onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4 mr-1" />Apply</Button>
        </div>
      </div>

      {/* My balance cards */}
      {me && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
          {myBalances.map((b) => (
            <Card key={b.type} className="p-3">
              <div className="text-xs text-muted-foreground capitalize">{b.type.replace("_", " ")}</div>
              <div className="text-lg font-semibold">{b.available}</div>
              <div className="text-xs text-muted-foreground">{b.used}/{b.allocated + b.cf} used</div>
            </Card>
          ))}
        </div>
      )}

      {showForm && (
        <Card className="p-4 space-y-2">
          <div className="grid sm:grid-cols-3 gap-2">
            {isPriv && (
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.employee_id ?? me?.id ?? ""} onChange={(e) => setF({ ...f, employee_id: e.target.value })}>
                <option value="">My request</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
              </select>
            )}
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.leave_type} onChange={(e) => setF({ ...f, leave_type: e.target.value })}>
              {TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
            </select>
            <div className="flex gap-1">
              <input type="date" className="h-9 flex-1 rounded-md border bg-background px-2 text-sm" value={f.start_date ?? ""} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
              <select className="h-9 rounded-md border bg-background px-1 text-xs" value={f.start_half_period ?? ""} onChange={(e) => setF({ ...f, start_half_period: e.target.value || null })} title="Half-day on start date">
                <option value="">Full</option>
                <option value="AM">AM ½</option>
                <option value="PM">PM ½</option>
              </select>
            </div>
            <div className="flex gap-1">
              <input type="date" className="h-9 flex-1 rounded-md border bg-background px-2 text-sm" value={f.end_date ?? ""} onChange={(e) => setF({ ...f, end_date: e.target.value })} />
              <select className="h-9 rounded-md border bg-background px-1 text-xs" value={f.end_half_period ?? ""} onChange={(e) => setF({ ...f, end_half_period: e.target.value || null })} title="Half-day on end date">
                <option value="">Full</option>
                <option value="AM">AM ½</option>
                <option value="PM">PM ½</option>
              </select>
            </div>
            <textarea className="rounded-md border bg-background px-2 py-1 text-sm sm:col-span-3" rows={2} placeholder="Reason" onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </div>
          <div className="text-xs text-muted-foreground">
            Tip: For a half-day on a single date, set the same date in both fields and pick AM or PM.
          </div>
          {isHr && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={!!f.override_nonworking} onChange={(e) => setF({ ...f, override_nonworking: e.target.checked })} />
              Override weekends &amp; company holidays (HR only)
            </label>
          )}
          <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button><Button size="sm" onClick={submit}>Submit</Button></div>
        </Card>
      )}

      <Tabs defaultValue={isPriv ? "pending" : "mine"}>
        <TabsList>
          {isPriv && <TabsTrigger value="pending">Pending Approvals ({pending.length})</TabsTrigger>}
          <TabsTrigger value="mine">{isPriv ? "All Requests" : "My Requests"} ({requests.length})</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          {isPriv && <TabsTrigger value="balances">All Balances ({balances.length})</TabsTrigger>}
        </TabsList>

        {isPriv && (
          <TabsContent value="pending">
            <Card className="p-0 overflow-x-auto">
              <RequestTable rows={pending} empMap={empMap} actions={(r) => (
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => act(r.id, "approved")}><Check className="h-3.5 w-3.5" /></Button>
                  <Button size="sm" variant="outline" onClick={() => act(r.id, "rejected")}><X className="h-3.5 w-3.5" /></Button>
                </div>
              )} />
            </Card>
          </TabsContent>
        )}

        <TabsContent value="mine">
          <Card className="p-0 overflow-x-auto">
            <RequestTable rows={requests} empMap={empMap} />
          </Card>
        </TabsContent>

        <TabsContent value="calendar">
          <LeaveCalendar requests={requests.filter((r) => r.status === "approved" || r.status === "pending")} empMap={empMap} showEmployee={isPriv} holidays={holidays} />
        </TabsContent>

        {isPriv && (
          <TabsContent value="balances">
            <Card className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50"><tr><th className="text-left p-3">Employee</th><th className="text-left p-3">Type</th><th className="text-right p-3">Allocated</th><th className="text-right p-3">Carried</th><th className="text-right p-3">Used</th><th className="text-right p-3">Available</th></tr></thead>
                <tbody>
                  {balances.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No balances. Click "Seed balances" to initialize.</td></tr>}
                  {balances.map((b) => {
                    const avail = Number(b.allocated) + Number(b.carried_forward) - Number(b.used);
                    return (
                      <tr key={b.id} className="border-t">
                        <td className="p-3">{empMap.get(b.employee_id)?.full_name ?? "—"}</td>
                        <td className="p-3 capitalize">{b.leave_type.replace("_", " ")}</td>
                        <td className="p-3 text-right tabular-nums">{b.allocated}</td>
                        <td className="p-3 text-right tabular-nums">{b.carried_forward}</td>
                        <td className="p-3 text-right tabular-nums">{b.used}</td>
                        <td className={`p-3 text-right tabular-nums font-medium ${avail <= 0 ? "text-rose-600" : ""}`}>{avail}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function RequestTable({ rows, empMap, actions }: { rows: any[]; empMap: Map<string, any>; actions?: (r: any) => any }) {
  if (rows.length === 0) {
    return <p className="p-6 text-sm text-center text-muted-foreground">None.</p>;
  }
  return (
    <>
      {/* Mobile cards */}
      <div className="sm:hidden divide-y">
        {rows.map((r) => (
          <div key={r.id} className="p-3 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium text-sm">{empMap.get(r.employee_id)?.full_name ?? "—"}</div>
                <div className="text-xs text-muted-foreground capitalize">{r.leave_type.replace("_", " ")}</div>
              </div>
              <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"} className="capitalize shrink-0">{r.status}</Badge>
            </div>
            <div className="text-xs text-muted-foreground">
              {format(new Date(r.start_date), "dd MMM")} → {format(new Date(r.end_date), "dd MMM yyyy")}
              <span className="ml-2 font-medium text-foreground">{Number(r.total_days)}d</span>
            </div>
            {r.reason && <p className="text-xs text-muted-foreground line-clamp-2">{r.reason}</p>}
            {actions && r.status === "pending" && <div className="pt-1">{actions(r)}</div>}
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <table className="w-full text-sm hidden sm:table">
        <thead className="bg-muted/50">
          <tr><th className="text-left p-3">Employee</th><th className="text-left p-3">Type</th><th className="text-left p-3">From</th><th className="text-left p-3">To</th><th className="text-right p-3">Days</th><th className="text-left p-3">Reason</th><th className="text-left p-3">Status</th>{actions && <th></th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-3">{empMap.get(r.employee_id)?.full_name ?? "—"}</td>
              <td className="p-3 capitalize">{r.leave_type.replace("_", " ")}</td>
              <td className="p-3">{format(new Date(r.start_date), "dd MMM")}</td>
              <td className="p-3">{format(new Date(r.end_date), "dd MMM yyyy")}</td>
              <td className="p-3 text-right tabular-nums">{Number(r.total_days)}{(r.start_half_period || r.end_half_period) && <span className="ml-1 text-[10px] text-muted-foreground">({[r.start_half_period && `start ${r.start_half_period}`, r.end_half_period && `end ${r.end_half_period}`].filter(Boolean).join(", ")})</span>}</td>
              <td className="p-3 text-muted-foreground max-w-[280px] truncate">{r.reason}</td>
              <td className="p-3"><Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>{r.status}</Badge></td>
              {actions && <td className="p-3">{r.status === "pending" && actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function LeaveCalendar({ requests, empMap, showEmployee, holidays = [] }: { requests: any[]; empMap: Map<string, any>; showEmployee: boolean; holidays?: any[] }) {
  const holidayMap = useMemo(() => new Map(holidays.map((h: any) => [h.holiday_date, h])), [holidays]);
  const [cursor, setCursor] = useState(new Date());
  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const byDay = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const r of requests) {
      const start = parseISO(r.start_date);
      const end = parseISO(r.end_date);
      for (const d of eachDayOfInterval({ start, end })) {
        const k = format(d, "yyyy-MM-dd");
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(r);
      }
    }
    return m;
  }, [requests]);

  return (
    <Card className="p-3 sm:p-4">
      <div className="flex items-center justify-between mb-3">
        <Button size="sm" variant="ghost" onClick={() => setCursor(subMonths(cursor, 1))}><ChevronLeft className="h-4 w-4" /></Button>
        <div className="font-semibold">{format(cursor, "MMMM yyyy")}</div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setCursor(new Date())}>Today</Button>
          <Button size="sm" variant="ghost" onClick={() => setCursor(addMonths(cursor, 1))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 mb-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Approved</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" /> Pending</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500/60" /> Holiday</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-muted-foreground/30" /> Weekend</span>
      </div>
      <div className="grid grid-cols-7 gap-1 text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="text-center font-medium text-muted-foreground py-1">{d}</div>
        ))}
        {days.map((d) => {
          const k = format(d, "yyyy-MM-dd");
          const items = byDay.get(k) ?? [];
          const inMonth = isSameMonth(d, cursor);
          const isToday = isSameDay(d, new Date());
          const dow = d.getDay();
          const isWeekend = dow === 0 || dow === 6;
          const holiday = holidayMap.get(k);
          const dayBg = holiday ? "bg-rose-500/10" : isWeekend ? "bg-muted/40" : inMonth ? "bg-background" : "bg-muted/30";
          return (
            <div key={k} className={`min-h-[80px] rounded-md border p-1 ${dayBg} ${isToday ? "ring-1 ring-primary" : ""}`}>
              <div className={`text-[11px] mb-1 flex items-center justify-between ${inMonth ? "" : "text-muted-foreground"}`}>
                <span>{format(d, "d")}</span>
                {holiday && <span className="text-[9px] text-rose-700 dark:text-rose-300 truncate ml-1" title={holiday.name}>{holiday.name}</span>}
              </div>
              <div className="space-y-0.5">
                {items.slice(0, 3).map((r) => {
                  const cls = r.status === "approved" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
                  const name = showEmployee ? (empMap.get(r.employee_id)?.full_name ?? "—") : r.leave_type;
                  return (
                    <div key={r.id} className={`text-[10px] truncate rounded border px-1 py-0.5 ${cls}`} title={`${empMap.get(r.employee_id)?.full_name ?? ""} • ${r.leave_type} • ${r.status}`}>
                      {name}
                    </div>
                  );
                })}
                {items.length > 3 && <div className="text-[10px] text-muted-foreground">+{items.length - 3} more</div>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
