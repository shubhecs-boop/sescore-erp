import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListChecks, AlertTriangle, CalendarDays, CircleDot } from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { cn } from "@/lib/utils";

/**
 * "My tasks" — everything assigned to or waiting on the signed-in user, pulled from
 * the modules that already carry an assignee / approver / owner, grouped by due date.
 */
export type TaskItem = { id: string; title: string; kind: string; due: string | null; to: string; sub?: string };

const safe = async (p: PromiseLike<{ data: unknown }>): Promise<any[]> => { try { return ((await p).data as any[]) ?? []; } catch { return []; } };

export async function fetchMyTasks(userId: string, employeeId: string | null): Promise<TaskItem[]> {
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const in14 = format(new Date(Date.now() + 14 * 86400000), "yyyy-MM-dd");
  const [lifecycle, tickets, snags, ncrs, leaves, travel, claims, rfis, myProjects] = await Promise.all([
    safe(supabase.from("lifecycle_tasks").select("id,title,due_date,status").eq("owner_user", userId).in("status", ["pending", "in_progress"])),
    safe(supabase.from("hr_tickets").select("id,subject,ticket_no,status,priority,created_at").eq("assigned_to", userId).neq("status", "closed").neq("status", "resolved")),
    safe(supabase.from("snags").select("id,title,status,severity,created_at,project_id,projects(name)").eq("assigned_to", userId).neq("status", "closed")),
    safe(supabase.from("qa_ncrs").select("id,ncr_no,description,status,target_close_date,project_id").eq("assigned_to", userId).not("status", "in", "(closed,rejected)")),
    safe(supabase.from("leave_requests").select("id,leave_type,start_date,employees(full_name)").eq("approver_id", userId).eq("status", "pending")),
    safe(supabase.from("travel_requests").select("id,request_no,purpose,from_date,employees(full_name)").eq("approver_id", userId).in("status", ["pending", "submitted"])),
    safe(supabase.from("expense_claims").select("id,claim_no,amount,claim_date,employees(full_name)").eq("approver_id", userId).eq("status", "submitted")),
    safe(supabase.from("rfis").select("id,rfi_no,subject,status,created_at").eq("raised_by", userId).not("status", "in", "(closed,answered)")),
    safe(supabase.from("projects").select("id,name").eq("project_manager_id", userId).eq("status", "active")),
  ]);
  const tasks: TaskItem[] = [];
  for (const t of lifecycle) tasks.push({ id: `lc-${t.id}`, title: t.title, kind: "Onboarding task", due: t.due_date, to: "/hrms/lifecycle" });
  for (const t of tickets) tasks.push({ id: `hr-${t.id}`, title: t.subject, kind: "HR ticket", due: null, to: "/hrms/helpdesk", sub: t.ticket_no });
  for (const s of snags) tasks.push({ id: `sn-${s.id}`, title: s.title, kind: "Snag", due: null, to: "/snags", sub: s.projects?.name });
  for (const n of ncrs) tasks.push({ id: `ncr-${n.id}`, title: n.description?.slice(0, 80) ?? "NCR", kind: "NCR", due: n.target_close_date, to: "/quality/ncrs", sub: n.ncr_no });
  for (const l of leaves) tasks.push({ id: `lv-${l.id}`, title: `Approve leave — ${l.employees?.full_name ?? ""} (${String(l.leave_type).replace("_", " ")})`, kind: "Approval", due: l.start_date, to: "/hrms/leave" });
  for (const t of travel) tasks.push({ id: `tr-${t.id}`, title: `Approve travel — ${t.employees?.full_name ?? ""}${t.purpose ? `: ${t.purpose}` : ""}`, kind: "Approval", due: t.from_date, to: "/hrms/travel", sub: t.request_no });
  for (const c of claims) tasks.push({ id: `ex-${c.id}`, title: `Approve expense — ${c.employees?.full_name ?? ""} · ₹${Number(c.amount).toLocaleString("en-IN")}`, kind: "Approval", due: null, to: "/hrms/expense-claims", sub: c.claim_no });
  for (const r of rfis) tasks.push({ id: `rfi-${r.id}`, title: r.subject, kind: "RFI awaiting answer", due: null, to: "/field/rfis", sub: r.rfi_no });
  if (myProjects.length) {
    const ids = myProjects.map((p) => p.id);
    const ms = await safe(supabase.from("project_milestones").select("id,name,target_date,completion_pct,project_id").in("project_id", ids).lt("completion_pct", 100).not("target_date", "is", null).lte("target_date", in14).order("target_date"));
    for (const m of ms) tasks.push({ id: `ms-${m.id}`, title: m.name, kind: "Milestone", due: m.target_date, to: `/projects/${m.project_id}/milestones`, sub: myProjects.find((p) => p.id === m.project_id)?.name });
  }
  void employeeId; void todayIso;
  return tasks;
}

const KIND_CLS: Record<string, string> = {
  Approval: "bg-violet-500/10 text-violet-700", Milestone: "bg-sky-500/10 text-sky-700", NCR: "bg-red-500/10 text-red-700",
  Snag: "bg-amber-500/10 text-amber-700", "RFI awaiting answer": "bg-slate-500/10 text-slate-700", "HR ticket": "bg-teal-500/10 text-teal-700", "Onboarding task": "bg-emerald-500/10 text-emerald-700",
};

export function MyTasksCard({ userId, employeeId }: { userId: string; employeeId: string | null }) {
  const { data = [], isLoading } = useQuery({ queryKey: ["my-tasks", userId], queryFn: () => fetchMyTasks(userId, employeeId), staleTime: 60_000 });
  const now = new Date();
  const dayOf = (d: string | null) => (d ? differenceInCalendarDays(new Date(d), now) : null);
  const groups = {
    overdue: data.filter((t) => { const n = dayOf(t.due); return n !== null && n < 0; }),
    today: data.filter((t) => dayOf(t.due) === 0),
    upcoming: data.filter((t) => { const n = dayOf(t.due); return n !== null && n > 0; }).sort((a, b) => (a.due! > b.due! ? 1 : -1)),
    anytime: data.filter((t) => t.due === null),
  };
  const Section = ({ title, items, tone }: { title: string; items: TaskItem[]; tone?: "danger" | "primary" }) => items.length === 0 ? null : (
    <div>
      <div className={cn("text-[11px] uppercase tracking-wider font-semibold mb-1.5 flex items-center gap-1.5", tone === "danger" ? "text-red-600" : tone === "primary" ? "text-primary" : "text-muted-foreground")}>
        {tone === "danger" ? <AlertTriangle className="h-3 w-3" /> : tone === "primary" ? <CircleDot className="h-3 w-3" /> : <CalendarDays className="h-3 w-3" />}{title} · {items.length}
      </div>
      <div className="space-y-1.5">
        {items.map((t) => {
          const n = dayOf(t.due);
          return (
            <Link key={t.id} to={t.to as any} className="flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs hover:border-primary/40 hover:bg-muted/30 transition-colors">
              <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium", KIND_CLS[t.kind] ?? "bg-muted")}>{t.kind}</span>
              <span className="flex-1 min-w-0 truncate">{t.title}{t.sub ? <span className="text-muted-foreground"> · {t.sub}</span> : null}</span>
              {t.due && (
                <span className={cn("shrink-0 text-[11px] whitespace-nowrap", n! < 0 ? "text-red-600 font-medium" : n === 0 ? "text-primary font-medium" : "text-muted-foreground")}>
                  {n! < 0 ? `${Math.abs(n!)}d overdue` : n === 0 ? "Today" : n === 1 ? "Tomorrow" : format(new Date(t.due), "dd MMM")}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
  return (
    <Card>
      <CardContent className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold flex items-center gap-2"><ListChecks className="h-4 w-4 text-primary" /> My tasks</h2>
          <Badge variant="secondary" className="text-[10px]">{data.length} open</Badge>
        </div>
        {isLoading ? <div className="text-xs text-muted-foreground">Loading…</div> : data.length === 0 ? (
          <div className="text-sm text-muted-foreground rounded-md border border-dashed p-4 text-center">Nothing assigned to you right now. Approvals, snags, NCRs, milestones and tickets assigned to you will show here with their due dates.</div>
        ) : (
          <>
            <Section title="Overdue" items={groups.overdue} tone="danger" />
            <Section title="Due today" items={groups.today} tone="primary" />
            <Section title="Coming up" items={groups.upcoming} />
            <Section title="No due date" items={groups.anytime} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
