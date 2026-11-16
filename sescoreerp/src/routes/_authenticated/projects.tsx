import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Can } from "@/components/role-gate";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/empty-state";
import { ProjectFormDrawer } from "@/components/projects/project-form-drawer";
import { HelpTip } from "@/components/projects/help-tip";
import { LangToggle } from "@/components/projects/lang-toggle";
import { useLang } from "@/lib/project-i18n";
import { BookOpen } from "lucide-react";
import {
  HardHat, IndianRupee, CheckCircle2, Clock, Plus, Search, AlertTriangle, Receipt, Wallet, Activity, MapPin, CalendarClock, Users,
} from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import {
  resolveProjectView, canSee, fmtCr, STATUS_STYLE, HEALTH_STYLE, VIEW_LABEL, PROJECT_STATUSES, manpowerCount,
} from "@/lib/project-dashboard";

export const Route = createFileRoute("/_authenticated/projects")({ component: ProjectsPage });

function ProjectsPage() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (path !== "/projects" && path !== "/projects/") return <Outlet />;
  return <ProjectsList />;
}

type Row = {
  id: string; project_code: string | null; name: string; status: string; contract_value: number | null;
  progress_pct: number | null; start_date: string | null; end_date: string | null; location: string | null;
  project_manager_id: string | null; clients: { name: string } | null;
  // derived
  billed: number; collected: number; invoiced: number; msTotal: number; msDone: number; msDelayed: number;
  openSnags: number; openRfis: number; manpower: number; lastDsr: string | null; timePct: number;
  health: "not_started" | "on_track" | "at_risk" | "delayed" | "completed"; pmName: string | null;
};

function ProjectsList() {
  const { roles } = useAuth();
  const { t } = useLang();
  const view = resolveProjectView(roles);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState(false);
  const todayIso = format(new Date(), "yyyy-MM-dd");

  const { data, isLoading } = useQuery({
    queryKey: ["projects-list"],
    queryFn: async () => {
      const { data: projects } = await supabase
        .from("projects")
        .select("id,project_code,name,status,contract_value,progress_pct,start_date,end_date,location,project_manager_id,clients(name)")
        .order("created_at", { ascending: false });
      const list = (projects ?? []) as any[];
      if (!list.length) return { list, ra: [], inv: [], ms: [], snags: [], rfis: [], dsr: [], pms: [] };
      const ids = list.map((p) => p.id);
      const pmIds = Array.from(new Set(list.map((p) => p.project_manager_id).filter(Boolean)));
      const safe = async (p: PromiseLike<{ data: unknown }>) => { try { return ((await p).data as any[]) ?? []; } catch { return []; } };
      const [ra, inv, ms, snags, rfis, dsr, pms] = await Promise.all([
        safe(supabase.from("ra_bills").select("project_id,gross_value,amount").in("project_id", ids)),
        safe(supabase.from("gst_invoices").select("project_id,total,paid_amount,doc_type").in("project_id", ids)),
        safe(supabase.from("project_milestones").select("project_id,completion_pct,target_date").in("project_id", ids)),
        safe(supabase.from("snags").select("project_id,status").in("project_id", ids).neq("status", "closed")),
        safe(supabase.from("rfis").select("project_id,status").in("project_id", ids)),
        safe(supabase.from("daily_site_reports").select("project_id,report_date,manpower").in("project_id", ids).gte("report_date", format(new Date(Date.now() - 14 * 86400000), "yyyy-MM-dd")).order("report_date", { ascending: false })),
        pmIds.length ? safe(supabase.from("profiles").select("id,full_name").in("id", pmIds as string[])) : Promise.resolve([] as any[]),
      ]);
      return { list, ra, inv, ms, snags, rfis, dsr, pms };
    },
  });

  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    const now = new Date();
    return data.list.map((p: any) => {
      const by = (arr: any[]) => arr.filter((x) => x.project_id === p.id);
      const billed = by(data.ra).reduce((s, r) => s + Number(r.gross_value || r.amount || 0), 0);
      const invRows = by(data.inv).filter((i) => !i.doc_type || i.doc_type === "tax");
      const invoiced = invRows.reduce((s, i) => s + Number(i.total || 0), 0);
      const collected = invRows.reduce((s, i) => s + Number(i.paid_amount || 0), 0);
      const ms = by(data.ms);
      const msDone = ms.filter((m) => Number(m.completion_pct || 0) >= 100).length;
      const msDelayed = ms.filter((m) => m.target_date && m.target_date < todayIso && Number(m.completion_pct || 0) < 100).length;
      const openRfis = by(data.rfis).filter((r) => !["closed", "answered"].includes(String(r.status ?? "open"))).length;
      const dsr = by(data.dsr);
      const start = p.start_date ? new Date(p.start_date) : null;
      const end = p.end_date ? new Date(p.end_date) : null;
      const total = start && end ? Math.max(1, differenceInCalendarDays(end, start)) : null;
      const timePct = total && start ? Math.min(100, Math.max(0, Math.round((differenceInCalendarDays(now, start) / total) * 100))) : 0;
      const phys = Number(p.progress_pct ?? 0);
      const overdue = !!end && end < now && !["completed", "closed"].includes(p.status);
      const health: Row["health"] =
        ["completed", "closed"].includes(p.status) ? "completed"
        : p.status === "planning" ? "not_started"
        : overdue || phys - timePct < -15 ? "delayed"
        : phys - timePct < -5 || msDelayed > 0 ? "at_risk" : "on_track";
      return {
        ...p, billed, collected, invoiced, msTotal: ms.length, msDone, msDelayed,
        openSnags: by(data.snags).length, openRfis,
        manpower: dsr[0] ? manpowerCount(dsr[0].manpower) : 0, lastDsr: dsr[0]?.report_date ?? null,
        timePct, health, pmName: data.pms.find((x: any) => x.id === p.project_manager_id)?.full_name ?? null,
      } as Row;
    });
  }, [data, todayIso]);

  const filtered = rows.filter((r) => {
    if (status !== "all" && r.status !== status) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [r.name, r.project_code, r.location, r.clients?.name, r.pmName].some((v) => v?.toLowerCase().includes(s));
  });

  const k = useMemo(() => ({
    total: rows.length,
    active: rows.filter((r) => r.status === "active").length,
    completed: rows.filter((r) => r.status === "completed" || r.status === "closed").length,
    atRisk: rows.filter((r) => r.health === "at_risk").length,
    delayed: rows.filter((r) => r.health === "delayed").length,
    orderBook: rows.reduce((s, r) => s + Number(r.contract_value ?? 0), 0),
    billed: rows.reduce((s, r) => s + r.billed, 0),
    collected: rows.reduce((s, r) => s + r.collected, 0),
    outstanding: rows.reduce((s, r) => s + Math.max(0, r.invoiced - r.collected), 0),
    manpower: rows.filter((r) => r.lastDsr === todayIso).reduce((s, r) => s + r.manpower, 0),
    openSnags: rows.reduce((s, r) => s + r.openSnags, 0),
    openRfis: rows.reduce((s, r) => s + r.openRfis, 0),
    dsrMissing: rows.filter((r) => r.status === "active" && r.lastDsr !== todayIso).length,
  }), [rows, todayIso]);

  const showFinance = canSee(view, "financeKpis");
  const showSite = canSee(view, "siteKpis");

  return (
    <div>
      <PageHeader
        title={t("Projects")}
        subtitle={`${t("Live execution dashboard across all sites.")} · ${t(VIEW_LABEL[view])}`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <LangToggle />
            <Link to={"/projects/glossary" as any}><Button variant="outline" size="sm"><BookOpen className="h-3.5 w-3.5 mr-1" /> {t("Glossary")}</Button></Link>
            <Can action="project.write">
              <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> {t("New project")}</Button>
            </Can>
          </div>
        }
      />

      {/* Portfolio KPIs — composition depends on the viewer's role */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-4">
        <Kpi label="Total projects" value={k.total} icon={HardHat} />
        <Kpi label="Active" value={k.active} icon={Clock} tone="primary" />
        <Kpi label="At risk" help="at_risk" value={k.atRisk} icon={AlertTriangle} tone={k.atRisk ? "warn" : undefined} />
        <Kpi label="Delayed" help="delayed" value={k.delayed} icon={CalendarClock} tone={k.delayed ? "danger" : undefined} />
        {showFinance ? (
          <>
            <Kpi label="Order book" help="order_book" value={fmtCr(k.orderBook)} icon={IndianRupee} />
            <Kpi label="Billed to date" help="gross_billed" value={fmtCr(k.billed)} icon={Receipt} />
            <Kpi label="Collected" help="collection" value={fmtCr(k.collected)} icon={Wallet} tone="ok" />
            <Kpi label="Outstanding" help="outstanding" value={fmtCr(k.outstanding)} icon={Activity} tone={k.outstanding > 0 ? "warn" : undefined} />
          </>
        ) : showSite ? (
          <>
            <Kpi label="Manpower today" help="manpower" value={k.manpower} icon={Users} />
            <Kpi label="Open snags" help="snags" value={k.openSnags} icon={AlertTriangle} tone={k.openSnags ? "warn" : undefined} />
            <Kpi label="Open RFIs" help="rfis" value={k.openRfis} icon={Activity} />
            <Kpi label="DSR missing today" help="dsr_approve" value={k.dsrMissing} icon={CalendarClock} tone={k.dsrMissing ? "danger" : undefined} />
          </>
        ) : (
          <>
            <Kpi label="Completed" value={k.completed} icon={CheckCircle2} tone="ok" />
            <Kpi label="Sites" value={rows.filter((r) => r.location).length} icon={MapPin} />
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, code, client, location, PM…" className="pl-8" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {PROJECT_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {k.delayed > 0 && (
        <Card className="mb-3 border-red-500/40 bg-red-500/5">
          <CardContent className="p-3 text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span><strong>{k.delayed}</strong> project{k.delayed > 1 ? "s are" : " is"} past the end date or more than 15% behind schedule — review timelines.</span>
          </CardContent>
        </Card>
      )}

      {!isLoading && rows.length === 0 ? (
        <EmptyState
          icon={HardHat}
          title="No projects yet"
          description={view === "exec" || view === "pm" ? "Create your first project to start tracking milestones, site reports, RA bills and costs." : "Projects will appear here once a project manager sets them up."}
          action={<Can action="project.write"><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> Create project</Button></Can>}
        />
      ) : (
        <ResponsiveTable
          rows={filtered}
          rowKey={(r) => r.id}
          primaryColumn="name"
          empty={isLoading ? "Loading…" : "No projects match the filters."}
          onRowClick={(r) => navigate({ to: "/projects/$projectId", params: { projectId: r.id } })}
          columns={[
            { key: "name", header: "Project", cell: (r) => (
              <Link to="/projects/$projectId" params={{ projectId: r.id }} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-muted-foreground"><span className="font-mono">{r.project_code ?? "—"}</span> · {r.clients?.name ?? "Internal"}</div>
              </Link>
            )},
            { key: "health", header: "Health", cell: (r) => <HealthPill health={r.health} /> },
            { key: "loc", header: "Location / PM", cell: (r) => (
              <div className="text-xs">
                <div>{r.location ?? "—"}</div>
                <div className="text-muted-foreground">{r.pmName ?? "No PM"}</div>
              </div>
            ), hideOnMobile: true },
            ...(showFinance ? [
              { key: "value", header: "Contract", cell: (r: Row) => <span className="font-mono text-sm">{fmtCr(r.contract_value)}</span> },
              { key: "billed", header: "Billed", cell: (r: Row) => (
                <div className="text-xs">
                  <div className="font-mono">{fmtCr(r.billed)}</div>
                  <div className="text-muted-foreground">{r.contract_value ? `${Math.round((r.billed / Number(r.contract_value)) * 100)}%` : "—"} · coll. {r.invoiced ? `${Math.round((r.collected / r.invoiced) * 100)}%` : "—"}</div>
                </div>
              ), hideOnMobile: true },
            ] : showSite ? [
              { key: "site", header: "Site today", cell: (r: Row) => (
                <div className="text-xs">
                  <div>{r.lastDsr === todayIso ? `${r.manpower} on site` : <span className="text-amber-600">DSR pending</span>}</div>
                  <div className="text-muted-foreground">{r.openSnags} snags · {r.openRfis} RFIs</div>
                </div>
              )},
            ] : []),
            { key: "progress", header: "Progress", cell: (r) => (
              <div className="min-w-[120px]">
                <div className="flex items-center gap-2">
                  <Progress value={Number(r.progress_pct ?? 0)} className="h-1.5 flex-1" />
                  <span className="text-xs font-mono w-9 text-right">{Number(r.progress_pct ?? 0)}%</span>
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">time {r.timePct}% · {r.msDone}/{r.msTotal} milestones{r.msDelayed ? ` · ${r.msDelayed} late` : ""}</div>
              </div>
            )},
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
            { key: "due", header: "Due", cell: (r) => r.end_date ? <span className="text-xs">{format(new Date(r.end_date), "dd MMM yy")}</span> : "—", hideOnMobile: true },
          ]}
        />
      )}

      <ProjectFormDrawer open={open} onOpenChange={setOpen} onSaved={(id) => navigate({ to: "/projects/$projectId", params: { projectId: id } })} />
    </div>
  );
}

function Kpi({ label, value, icon: Icon, tone, help }: { label: string; value: string | number; icon: any; tone?: "primary" | "ok" | "warn" | "danger"; help?: string }) {
  const { t } = useLang();
  const ring = tone === "primary" ? "border-primary/30 bg-primary/5" : tone === "warn" ? "border-amber-500/30 bg-amber-500/5" : tone === "danger" ? "border-red-500/30 bg-red-500/5" : tone === "ok" ? "border-emerald-500/30 bg-emerald-500/5" : "";
  const ic = tone === "warn" ? "text-amber-600" : tone === "danger" ? "text-red-600" : tone === "ok" ? "text-emerald-600" : tone === "primary" ? "text-primary" : "text-muted-foreground";
  return (
    <Card className={ring}>
      <CardContent className="p-3 flex items-center justify-between gap-2">
        <div className="min-w-0"><div className="text-[11px] text-muted-foreground flex items-center gap-1"><span className="truncate">{t(label)}</span>{help && <HelpTip k={help} />}</div><div className="text-xl font-bold mt-0.5 truncate">{value}</div></div>
        <Icon className={`h-5 w-5 shrink-0 ${ic}`} />
      </CardContent>
    </Card>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant="outline" className={`capitalize ${STATUS_STYLE[status] ?? ""}`}>{status?.replace("_", " ")}</Badge>;
}

export function HealthPill({ health }: { health: keyof typeof HEALTH_STYLE }) {
  const { t } = useLang();
  const h = HEALTH_STYLE[health];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${h.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${h.dot}`} /> {t(h.label)}
    </span>
  );
}
