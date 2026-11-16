import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResponsiveTable } from "@/components/responsive-table";
import { ProjectAiCard } from "@/components/projects/project-ai-card";
import {
  Coins, Wallet, Receipt, Handshake, PiggyBank, Activity, TrendingUp, ClipboardList, Flag, ListChecks, ShieldAlert,
  CalendarDays, History, AlertTriangle, Info, Users, HardHat, FileQuestion, ShieldCheck, Truck, FileSignature, CheckCircle2, Clock, CircleDot, Gauge,
} from "lucide-react";
import { format, formatDistanceToNowStrict } from "date-fns";
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, Legend,
} from "recharts";
import {
  fetchProjectBundle, computeProjectMetrics, resolveProjectView, canSee, categoriesFor, fmtCr, HEALTH_STYLE,
  type ProjectMetrics, type ProjectBundle, type ProjectView, type ActionItem, type Category,
} from "@/lib/project-dashboard";
import { Rocket, Pencil, Sun } from "lucide-react";
import { HelpTip } from "@/components/projects/help-tip";
import { actionNextStep, riskSuggestion } from "@/lib/project-help";
import { useLang } from "@/lib/project-i18n";

/** Translate a label-ish ReactNode: strings and string children of fragments/arrays. */
function useT() {
  const { t } = useLang();
  const tn = (n: React.ReactNode): React.ReactNode => {
    if (typeof n === "string") return t(n.trim()) === n.trim() ? n : n.replace(n.trim(), t(n.trim()));
    if (Array.isArray(n)) return n.map((c, i) => <span key={i}>{tn(c)}</span>);
    return n;
  };
  return { t, tn };
}

/* ================================================================== */
/* "Today for you" — one line per role so the first thing read is the work */
/* ================================================================== */

function FocusStrip({ m, view, base }: { m: ProjectMetrics; view: ProjectView; base: string }) {
  const parts: { text: string; to?: string; warn?: boolean }[] = [];
  if (view === "site") {
    parts.push(m.dsrMissingToday ? { text: "Today's DSR not filed yet", to: `${base}/dsr`, warn: true } : { text: "Today's DSR filed ✓", to: `${base}/dsr` });
    if (m.openRfis) parts.push({ text: `${m.openRfis} RFI${m.openRfis > 1 ? "s" : ""} waiting for answers`, to: "/field/rfis", warn: true });
    if (m.openSnags) parts.push({ text: `${m.openSnags} snag${m.openSnags > 1 ? "s" : ""} to fix`, to: "/snags" });
    if (m.openNcrs) parts.push({ text: `${m.openNcrs} NCR${m.openNcrs > 1 ? "s" : ""} open`, to: "/quality/ncrs", warn: true });
    if (m.expiringPermits) parts.push({ text: `${m.expiringPermits} permit${m.expiringPermits > 1 ? "s" : ""} expiring this week`, to: "/hse/permits", warn: true });
  } else if (view === "finance") {
    if (m.overdueReceivables > 0) parts.push({ text: `${fmtCr(m.overdueReceivables)} overdue from client`, to: "/finance/aging", warn: true });
    const ra = m.actions.find((a) => a.id === "ra-pending");
    if (ra) parts.push({ text: ra.title, to: `${base}/ra-bills` });
    if (m.wo.pendingCertification) parts.push({ text: `${m.wo.pendingCertification} subcontractor bill${m.wo.pendingCertification > 1 ? "s" : ""} to certify`, to: `${base}/sc-bills` });
    parts.push({ text: `Collected ${m.collectionPct.toFixed(0)}% of invoiced · billed ${m.billingPct.toFixed(0)}% of contract` });
  } else {
    const h = HEALTH_STYLE[m.health];
    parts.push({ text: `Project is ${h.label.toLowerCase()} — ${m.physicalPct}% done vs ${m.timePct}% time used`, warn: m.health === "delayed" || m.health === "at_risk" });
    const top = m.actions.filter((a) => a.severity === "high")[0] ?? m.actions[0];
    if (top) parts.push({ text: `Top action: ${top.title}`, to: top.to.startsWith("/") && !["/dsr", "/milestones", "/ra-bills", "/sc-bills", "/evm"].includes(top.to) ? top.to : base + top.to, warn: top.severity === "high" });
    if (m.milestones.next) parts.push({ text: `Next milestone: ${m.milestones.next.name}${m.milestones.next.target_date ? ` (${format(new Date(m.milestones.next.target_date), "dd MMM")})` : ""}`, to: `${base}/milestones` });
  }
  if (!parts.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border bg-card px-3 py-2 text-xs" data-tour="focus">
      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Sun className="h-3.5 w-3.5 text-amber-500" /> <TodayLabel /></span>
      {parts.map((p, i) => {
        const cls = `inline-flex items-center gap-1 ${p.warn ? "text-amber-700 dark:text-amber-400 font-medium" : "text-muted-foreground"} ${p.to ? "hover:underline" : ""}`;
        return p.to ? <Link key={i} to={p.to as any} className={cls}>• {p.text}</Link> : <span key={i} className={cls}>• {p.text}</span>;
      })}
    </div>
  );
}

/* ================================================================== */
/* Getting-started checklist — shown until the project is fully set up */
/* ================================================================== */

/** The header's Edit drawer lives in the layout; this event asks it to open. */
export const PROJECT_EDIT_EVENT = "project:edit";

function TodayLabel() { const { t } = useLang(); return <>{t("Today for you")}</>; }

function SetupCard({ bundle, base }: { bundle: ProjectBundle; base: string }) {
  const { lang } = useLang();
  const p = bundle.project;
  const openEdit = () => window.dispatchEvent(new CustomEvent(PROJECT_EDIT_EVENT));
  const steps: { done: boolean; label: string; to?: string; onClick?: () => void }[] = [
    { done: !!p.start_date && !!p.end_date, label: "Set start & planned completion dates", onClick: openEdit },
    { done: Number(p.contract_value) > 0, label: "Enter contract value", onClick: openEdit },
    { done: !!bundle.pm, label: "Assign a project manager", onClick: openEdit },
    { done: bundle.milestones.length > 0, label: "Add weighted milestones", to: `${base}/milestones` },
    { done: bundle.budgets.length > 0, label: "Add budget lines (EVM)", to: `${base}/evm` },
    { done: bundle.dsr.length > 0, label: "File the first daily site report", to: `${base}/dsr` },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <Card className="border-primary/30 bg-primary/5" data-tour="setup">
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-sm font-semibold"><Rocket className="h-4 w-4 text-primary" /> {lang === "hi" ? `शुरुआत करें — ${steps.length} में से ${done} पूरे` : `Getting started — ${done} of ${steps.length} complete`}</div>
          <div className="w-40"><Progress value={(done / steps.length) * 100} className="h-1.5" /></div>
        </div>
        <p className="text-xs text-muted-foreground mb-3">{lang === "hi" ? "डैशबोर्ड लाइव डेटा से चलता है। ये स्टेप पूरे करें — प्रगति, खर्च, शेड्यूल और रिस्क ट्रैकिंग चालू हो जाएगी।" : "The dashboard is driven by live data. Complete these to light up progress, cost, schedule and risk tracking."}</p>
        <div className="flex flex-wrap gap-2">
          {steps.map((s) => {
            const cls = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${s.done ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-background hover:border-primary/50 hover:text-primary"}`;
            const inner = <>{s.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.to ? <ClipboardList className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}{s.label}</>;
            if (s.done) return <span key={s.label} className={cls}>{inner}</span>;
            if (s.to) return <Link key={s.label} to={s.to as any} className={cls}>{inner}</Link>;
            return <button key={s.label} type="button" onClick={s.onClick} className={cls}>{inner}</button>;
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/_authenticated/projects/$projectId/")({ component: Overview });

/* Chart palette: brand red for actuals, charcoal for plan, semantic greens/ambers for status.
 * Theme tokens are oklch(), so reference them as var(--x) — hsl(var(--x)) renders black. */
const C = {
  primary: "var(--primary)",
  muted: "var(--muted)",
  track: "#e2e8f0",
  grid: "var(--border)",
  plan: "#475569",
  done: "#10b981",
  prog: "#0ea5e9",
  todo: "#cbd5e1",
  review: "#f59e0b",
  budget: "#2563eb",
  actual: "#16a34a",
};

function Overview() {
  const { projectId } = Route.useParams();
  const { roles } = useAuth();
  const view = resolveProjectView(roles);

  const { data: bundle, isLoading } = useQuery({
    queryKey: ["project-bundle", projectId],
    queryFn: () => fetchProjectBundle(projectId),
    staleTime: 30_000,
  });

  if (isLoading || !bundle) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-[76px]" />)}</div>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[230px]" />)}</div>
        <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[230px]" />)}</div>
      </div>
    );
  }

  const m = computeProjectMetrics(bundle);
  const p = bundle.project;
  const base = `/projects/${projectId}`;
  const cats = categoriesFor(view);
  const actions = m.actions.filter((a) => cats.includes(a.category));
  const risks = m.risks.filter((r) => cats.includes(r.category));
  const activity = m.activity.filter((a) => cats.includes(a.category)).slice(0, 8);

  return (
    <div className="space-y-4">
      {/* ---------------- Getting started (only while the project is still being set up) ---------------- */}
      {(view === "exec" || view === "pm") && <SetupCard bundle={bundle} base={base} />}
      {view !== "viewer" && <FocusStrip m={m} view={view} base={base} />}

      {/* ---------------- KPI strip (role-dependent) ---------------- */}
      {canSee(view, "financeKpis") && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3" data-tour="kpis">
          <Kpi icon={Coins} label="Contract Value" help="contract_value" value={fmtCr(m.contractValue)} tone="slate" />
          <Kpi icon={Wallet} label="Approved Budget" help="approved_budget" value={m.approvedBudget == null ? "Not set" : fmtCr(m.approvedBudget)} tone="blue" hint={m.approvedBudget == null ? "Add budget lines in EVM" : `${Math.round(m.budgetUsedPct)}% used`} />
          <Kpi icon={Receipt} label="Actual Expense" help="actual_expense" value={fmtCr(m.actualExpense)} tone="red" hint={`Mat ${fmtCr(m.materialCost)} · SC ${fmtCr(m.subcontractCost)}`} />
          <Kpi icon={Handshake} label="Committed Cost" help="committed_cost" value={fmtCr(m.committedCost)} tone="violet" hint={`${m.procurement.openPos} open POs`} />
          <Kpi icon={PiggyBank} label="Remaining" help="remaining" value={fmtCr(m.remainingBudget)} tone={m.remainingBudget < 0 ? "red" : "green"} hint={m.approvedBudget == null ? "budget vs contract" : "of approved budget"} />
          <Ring label="Billing" help="billing" pct={m.billingPct} color={C.budget} hint={`${fmtCr(m.grossBilled)} of contract`} />
          <Ring label="Collection" help="collection" pct={m.collectionPct} color={C.actual} hint={`${fmtCr(m.collected)} of ${fmtCr(m.invoicedTotal)}`} />
        </div>
      )}
      {canSee(view, "siteKpis") && view === "site" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" data-tour="kpis">
          <Kpi icon={Users} label="Manpower on site" help="manpower" value={m.manpowerToday} tone="blue" hint={`7-day avg ${m.manpowerAvg7}`} />
          <Kpi icon={ClipboardList} label="DSR to approve" help="dsr_approve" value={m.dsrPendingApproval} tone={m.dsrPendingApproval ? "amber" : "slate"} hint={m.dsrMissingToday ? "Today's DSR missing" : "Today's DSR filed"} />
          <Kpi icon={AlertTriangle} label="Open Snags" help="snags" value={m.openSnags} tone={m.openSnags ? "amber" : "slate"} />
          <Kpi icon={FileQuestion} label="Open RFIs" help="rfis" value={m.openRfis} tone={m.openRfis ? "amber" : "slate"} />
          <Kpi icon={ShieldAlert} label="Open NCRs" help="ncrs" value={m.openNcrs} tone={m.openNcrs ? "red" : "slate"} />
          <Kpi icon={HardHat} label="HSE Incidents" help="incidents" value={m.openIncidents} tone={m.openIncidents ? "red" : "green"} hint="open" />
          <Kpi icon={ShieldCheck} label="Active Permits" help="permits" value={m.activePermits} tone="green" hint={m.expiringPermits ? `${m.expiringPermits} expiring ≤7d` : "none expiring"} />
          <Kpi icon={Gauge} label="QA Pass Rate" help="qa_pass" value={m.inspectionPassPct == null ? "—" : `${m.inspectionPassPct}%`} tone="violet" hint={`${bundle.inspections.length} inspections`} />
        </div>
      )}
      {/* Exec / PM already have the finance row — site health becomes a compact one-line strip. */}
      {canSee(view, "siteKpis") && view !== "site" && (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
          <Mini icon={Users} label="Manpower" help="manpower" value={m.manpowerToday} hint={`avg ${m.manpowerAvg7}`} />
          <Mini icon={ClipboardList} label="DSR to approve" help="dsr_approve" value={m.dsrPendingApproval} tone={m.dsrPendingApproval || m.dsrMissingToday ? "amber" : undefined} hint={m.dsrMissingToday ? "today missing" : "today filed"} />
          <Mini icon={AlertTriangle} label="Open snags" help="snags" value={m.openSnags} tone={m.openSnags ? "amber" : undefined} />
          <Mini icon={FileQuestion} label="Open RFIs" help="rfis" value={m.openRfis} tone={m.openRfis ? "amber" : undefined} />
          <Mini icon={ShieldAlert} label="Open NCRs" help="ncrs" value={m.openNcrs} tone={m.openNcrs ? "red" : undefined} />
          <Mini icon={HardHat} label="HSE incidents" help="incidents" value={m.openIncidents} tone={m.openIncidents ? "red" : "green"} />
          <Mini icon={ShieldCheck} label="Active permits" help="permits" value={m.activePermits} tone="green" hint={m.expiringPermits ? `${m.expiringPermits} expiring` : undefined} />
          <Mini icon={Gauge} label="QA pass rate" help="qa_pass" value={m.inspectionPassPct == null ? "—" : `${m.inspectionPassPct}%`} hint={`${bundle.inspections.length} insp.`} />
        </div>
      )}
      {view === "viewer" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-tour="kpis">
          <Kpi icon={Activity} label="Overall Progress" help="progress" value={`${m.physicalPct}%`} tone="green" />
          <Kpi icon={Clock} label="Time Elapsed" help="time_elapsed" value={`${m.timePct}%`} tone="slate" />
          <Kpi icon={Flag} label="Milestones" help="milestones" value={`${m.milestones.completed}/${m.milestones.total}`} tone="blue" />
          <Kpi icon={CalendarDays} label="Days Remaining" help="days_remaining" value={m.daysRemaining == null ? "—" : m.daysRemaining < 0 ? `${Math.abs(m.daysRemaining)} over` : m.daysRemaining} tone={m.isOverdue ? "red" : "slate"} />
        </div>
      )}

      {/* ---------------- Row 2: progress / cost / trend / details ---------------- */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3" data-tour="charts">
        {canSee(view, "progress") && <ProgressCard m={m} />}
        {canSee(view, "budgetChart") ? <BudgetCard m={m} base={base} /> : canSee(view, "siteKpis") ? <ManpowerCard m={m} base={base} /> : <ScheduleCard m={m} />}
        {canSee(view, "trend") && <TrendCard m={m} />}
        {canSee(view, "details") && <DetailsCard bundle={bundle} m={m} view={view} />}
      </div>

      {/* ---------------- Row 3: actions / milestones / work items or collections / risks ---------------- */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3" data-tour="actions">
        {canSee(view, "actions") && <ActionsCard actions={actions} base={base} />}
        {canSee(view, "milestones") && <MilestonesCard bundle={bundle} base={base} />}
        {canSee(view, "workItems") ? <WorkItemsCard m={m} /> : canSee(view, "collections") ? <CollectionsCard m={m} base={base} /> : <ScheduleCard m={m} />}
        {canSee(view, "risks") && <RisksCard risks={risks} />}
      </div>

      {/* ---------------- Row 4: timeline / activity / AI ---------------- */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {canSee(view, "timeline") ? <TimelineCard m={m} base={base} /> : <CollectionsCard m={m} base={base} />}
        {canSee(view, "activity") ? <ActivityCard activity={activity} /> : <MilestoneListCard bundle={bundle} />}
        {canSee(view, "ai") && <div data-tour="ai" className="flex"><div className="flex-1 flex flex-col [&>*]:flex-1"><ProjectAiCard project={p} metrics={m} view={view} /></div></div>}
      </div>

      {/* ---------------- Row 5: commercial sub-ledgers (finance/pm/exec) + HSEQ (site/pm/exec) ---------------- */}
      {(canSee(view, "subcontract") || canSee(view, "procurement") || canSee(view, "hseq")) && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {canSee(view, "subcontract") && <SubcontractCard m={m} base={base} />}
          {canSee(view, "procurement") && <ProcurementCard m={m} />}
          {canSee(view, "hseq") && <HseqCard bundle={bundle} m={m} />}
          {canSee(view, "collections") && !canSee(view, "hseq") && <CollectionsCard m={m} base={base} />}
        </div>
      )}

      {/* ---------------- Row 6: site registers ---------------- */}
      {canSee(view, "registers") && <RegistersCard bundle={bundle} />}
    </div>
  );
}

/* ================================================================== */
/* Tiles                                                               */
/* ================================================================== */

const TONE: Record<string, string> = {
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  blue: "bg-sky-500/10 text-sky-600",
  red: "bg-red-500/10 text-red-600",
  violet: "bg-violet-500/10 text-violet-600",
  green: "bg-emerald-500/10 text-emerald-600",
  amber: "bg-amber-500/10 text-amber-600",
};

function Kpi({ icon: Icon, label, value, tone = "slate", hint, help }: { icon: any; label: string; value: string | number; tone?: keyof typeof TONE; hint?: string; help?: string }) {
  const { t } = useLang();
  return (
    <Card>
      <CardContent className="p-3 flex items-start gap-2.5">
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONE[tone]}`}><Icon className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-muted-foreground leading-tight flex items-center gap-1"><span className="truncate" title={t(label)}>{t(label)}</span>{help && <HelpTip k={help} />}</div>
          <div className="text-base font-bold leading-tight truncate mt-0.5">{typeof value === "string" ? t(value) : value}</div>
          {hint && <div className="text-[10px] text-muted-foreground leading-tight truncate">{hint}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

/** Compact one-line stat used for the secondary (site) strip on exec / PM views. */
function Mini({ icon: Icon, label, value, tone, hint, help }: { icon: any; label: string; value: string | number; tone?: "amber" | "red" | "green"; hint?: string; help?: string }) {
  const { t } = useLang();
  const v = tone === "amber" ? "text-amber-600" : tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : "";
  return (
    <div className="rounded-lg border bg-card px-2.5 py-2 flex items-center gap-2 min-w-0">
      <Icon className={`h-3.5 w-3.5 shrink-0 ${v || "text-muted-foreground"}`} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-[10px] text-muted-foreground flex items-center gap-1"><span className="truncate">{t(label)}</span>{help && <HelpTip k={help} />}</div>
        <div className="flex items-baseline gap-1.5">
          <span className={`text-sm font-bold tabular-nums ${v}`}>{value}</span>
          {hint && <span className="text-[10px] text-muted-foreground truncate">{hint}</span>}
        </div>
      </div>
    </div>
  );
}

function Ring({ label, pct, color, hint, help }: { label: string; pct: number; color: string; hint?: string; help?: string }) {
  const { t } = useLang();
  const v = Math.max(0, Math.min(100, pct));
  const data = [{ v }, { v: 100 - v }];
  return (
    <Card>
      <CardContent className="p-3 flex items-start gap-2.5">
        <div className="h-8 w-8 shrink-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie data={data} dataKey="v" innerRadius={11} outerRadius={16} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
                <Cell fill={color} /><Cell fill={C.track} />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-muted-foreground leading-tight flex items-center gap-1"><span className="truncate">{t(label)}</span>{help && <HelpTip k={help} />}</div>
          <div className="text-base font-bold leading-tight mt-0.5">{Math.round(v)}%</div>
          {hint && <div className="text-[10px] text-muted-foreground leading-tight truncate">{hint}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

function Title({ icon: Icon, children, action, help }: { icon: any; children: React.ReactNode; action?: React.ReactNode; help?: string }) {
  const { tn } = useT();
  return (
    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
      <CardTitle className="text-sm flex items-center gap-2"><Icon className="h-4 w-4 text-primary" /> {tn(children)}{help && <HelpTip k={help} className="ml-0.5" />}</CardTitle>
      {action}
    </CardHeader>
  );
}

/** Empty state with an optional next step, so a blank card is never a dead end. */
function Empty({ children, action }: { children: React.ReactNode; action?: { label: string; to?: string; onClick?: () => void } }) {
  const btn = "inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-xs font-medium hover:border-primary/50 hover:text-primary";
  return (
    <div className="text-xs text-muted-foreground py-6 text-center space-y-2">
      <div>{children}</div>
      {action && (action.to
        ? <Link to={action.to as any} className={btn}>{action.label} →</Link>
        : <button type="button" onClick={action.onClick} className={btn}>{action.label} →</button>)}
    </div>
  );
}
const openEditDrawer = () => window.dispatchEvent(new CustomEvent("project:edit"));

function ViewAll({ to }: { to: string }) {
  const { t } = useLang();
  return <Link to={to as any} className="text-xs text-primary hover:underline">{t("View All")}</Link>;
}

/* ================================================================== */
/* Row 2                                                               */
/* ================================================================== */

function ProgressCard({ m }: { m: ProjectMetrics }) {
  const { t } = useLang();
  const s = m.progressSplit;
  const data = [
    { name: "Completed", value: s.completed, color: C.done },
    { name: "In Progress", value: s.inProgress, color: C.prog },
    { name: "Not Started", value: s.notStarted, color: C.todo },
  ];
  return (
    <Card>
      <Title icon={Activity} help="progress">Project Progress</Title>
      <CardContent className="px-4 flex items-center gap-3">
        <div className="h-[112px] w-[112px] shrink-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie data={data.filter((d) => d.value > 0)} dataKey="value" innerRadius={38} outerRadius={54} paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}>
                {data.filter((d) => d.value > 0).map((d) => <Cell key={d.name} fill={d.color} />)}
              </Pie>
              <Tooltip formatter={(v: any) => `${v}%`} contentStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 grid place-items-center pointer-events-none">
            <div className="text-center"><div className="text-xl font-bold leading-none">{m.physicalPct}%</div><div className="text-[9px] text-muted-foreground mt-0.5">{t("Overall")}</div></div>
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
          {data.map((d) => (
            <div key={d.name} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-muted-foreground whitespace-nowrap"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />{t(d.name)}</span>
              <span className="font-semibold tabular-nums">{d.value}%</span>
            </div>
          ))}
          <div className="pt-2 border-t text-[11px] text-muted-foreground leading-snug">
            <div>{t("Time elapsed")} <span className="font-medium text-foreground">{m.timePct}%</span></div>
            <div className={m.physVsTime < -5 ? "text-red-600 font-medium" : m.physVsTime > 0 ? "text-emerald-600 font-medium" : ""}>{m.physVsTime >= 0 ? "+" : ""}{m.physVsTime}% {t("vs plan")}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function BudgetCard({ m, base }: { m: ProjectMetrics; base: string }) {
  const hasBudget = m.approvedBudget != null;
  const data = hasBudget ? m.budgetChart.filter((d) => d.budget > 0 || d.actual > 0) : [{ head: "Total", budget: m.contractValue, actual: m.actualExpense }];
  const nothing = data.every((d) => d.budget <= 0 && d.actual <= 0);
  const cr = (v: number) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(0)}L` : v >= 1e3 ? `₹${Math.round(v / 1000)}K` : `₹${v}`);
  return (
    <Card>
      <Title icon={Wallet} help="approved_budget">Budget vs Actual</Title>
      <CardContent>
        {nothing ? (
          <Empty action={hasBudget ? undefined : { label: "Add budget lines", to: `${base}/evm` }}>
            No budget or spend yet.
            <div className="mt-1">{hasBudget ? "Costs appear here as POs, subcontractor bills and fuel are recorded." : "Add planned cost by head (Material, Subcontract, Equipment) to compare against actual spend."}</div>
          </Empty>
        ) : (
          <div className="h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={C.grid} />
                <XAxis dataKey="head" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={cr} axisLine={false} tickLine={false} width={48} />
                <Tooltip formatter={(v: any) => fmtCr(Number(v))} contentStyle={{ fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                <Bar dataKey="budget" name={hasBudget ? "Budget" : "Contract"} fill={C.budget} radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual" fill={C.actual} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span>Committed {fmtCr(m.committedCost)}</span>
          <span className={m.budgetUsedPct > 100 ? "text-red-600 font-medium" : ""}>{Math.round(m.budgetUsedPct)}% used</span>
        </div>
      </CardContent>
    </Card>
  );
}

function ManpowerCard({ m, base }: { m: ProjectMetrics; base: string }) {
  return (
    <Card>
      <Title icon={Users} help="manpower">Manpower — last 7 DSRs</Title>
      <CardContent>
        {m.manpowerSeries.length === 0 ? <Empty action={{ label: "File today's site report", to: `${base}/dsr` }}>No site reports yet. Manpower per day appears here from DSRs.</Empty> : (
          <div className="h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={m.manpowerSeries.map((d) => ({ ...d, label: format(new Date(d.date), "dd MMM") }))} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={C.grid} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ fontSize: 12 }} />
                <Bar dataKey="manpower" name="On site" fill={C.prog} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-1 text-[11px] text-muted-foreground">Average {m.manpowerAvg7} / day · latest {m.manpowerToday}</div>
      </CardContent>
    </Card>
  );
}

function ScheduleCard({ m }: { m: ProjectMetrics }) {
  return (
    <Card>
      <Title icon={CalendarDays}>Schedule</Title>
      <CardContent className="space-y-3">
        <Bar2 label="Physical progress" pct={m.physicalPct} color={C.done} />
        <Bar2 label="Time elapsed" pct={m.timePct} color={C.plan} />
        <div className="text-xs text-muted-foreground pt-2 border-t">
          {m.daysRemaining == null ? "No end date set" : m.isOverdue ? <span className="text-red-600 font-medium">{Math.abs(m.daysRemaining)} days overdue</span> : `${m.daysRemaining} days remaining`}
          {m.totalDays ? ` · ${m.elapsedDays} of ${m.totalDays} days elapsed` : ""}
        </div>
      </CardContent>
    </Card>
  );
}

function Bar2({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1"><span className="text-muted-foreground">{label}</span><span className="font-mono">{Math.round(pct)}%</span></div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>
    </div>
  );
}

function TrendCard({ m }: { m: ProjectMetrics }) {
  const last = m.trend.filter((t) => t.actual != null).slice(-1)[0];
  return (
    <Card>
      <Title icon={TrendingUp} help="trend">Progress Trend</Title>
      <CardContent>
        {m.trend.length < 2 ? <Empty action={{ label: "Set project dates", onClick: openEditDrawer }}>Set a start date and planned completion to see planned vs actual progress month by month.</Empty> : (
          <div className="h-[150px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={m.trend} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={C.grid} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: any) => `${v}%`} contentStyle={{ fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                <Line type="monotone" dataKey="planned" name="Planned" stroke={C.plan} strokeDasharray="4 3" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="actual" name="Actual" stroke={C.done} dot={{ r: 2.5 }} strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {last && <div className="mt-1 text-[11px] text-muted-foreground">Latest actual <span className="font-medium text-foreground">{last.actual}%</span> vs planned {last.planned}% ({last.label})</div>}
      </CardContent>
    </Card>
  );
}

function DetailsCard({ bundle, m, view }: { bundle: ProjectBundle; m: ProjectMetrics; view: ProjectView }) {
  const { t } = useLang();
  const p = bundle.project;
  const rows: [string, React.ReactNode][] = [
    ["Project ID", <span className="font-mono">{p.project_code ?? "—"}</span>],
    ["Client", p.clients?.name ?? t("Internal")],
    ["Project Manager", bundle.pm?.full_name ?? t("Unassigned")],
    ["Start Date", p.start_date ? format(new Date(p.start_date), "dd MMM yyyy") : "—"],
    ["Planned Completion", p.end_date ? format(new Date(p.end_date), "dd MMM yyyy") : "—"],
    ["Location", p.location ?? "—"],
  ];
  if (canSee(view, "financeKpis")) rows.push(["Contract Value", fmtCr(m.contractValue)]);
  if (bundle.sites.length) rows.push(["Geofenced sites", String(bundle.sites.length)]);
  if (bundle.drawings) rows.push(["Drawings", String(bundle.drawings)]);
  if (m.evm) rows.push(["SPI / CPI", `${m.evm.spi?.toFixed(2) ?? "—"} / ${m.evm.cpi?.toFixed(2) ?? "—"}`]);
  return (
    <Card>
      <Title icon={ListChecks} help="health">Project Details</Title>
      <CardContent className="space-y-0.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-1 border-b last:border-0 border-dashed">
            <span className="text-muted-foreground text-xs">{t(k)}</span>
            <span className="text-right text-xs font-medium truncate">{v}</span>
          </div>
        ))}
        <div className="pt-2 flex items-center justify-between">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${HEALTH_STYLE[m.health].cls}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${HEALTH_STYLE[m.health].dot}`} /> {t(HEALTH_STYLE[m.health].label)}
          </span>
          {m.daysRemaining != null && <span className="text-[11px] text-muted-foreground">{m.isOverdue ? `${Math.abs(m.daysRemaining)}d overdue` : `${m.daysRemaining}d left`}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

/* ================================================================== */
/* Row 3                                                               */
/* ================================================================== */

const SEV: Record<ActionItem["severity"], { cls: string; icon: any; label: string }> = {
  high: { cls: "border-red-500/40 bg-red-500/5", icon: AlertTriangle, label: "High" },
  medium: { cls: "border-amber-500/40 bg-amber-500/5", icon: AlertTriangle, label: "Medium" },
  info: { cls: "border-sky-500/40 bg-sky-500/5", icon: Info, label: "Info" },
};

function ActionsCard({ actions, base }: { actions: ActionItem[]; base: string }) {
  return (
    <Card>
      <Title icon={Flag} help="actions">Management Actions {actions.length > 0 && <Badge variant="secondary" className="text-[10px] ml-1">{actions.length}</Badge>}</Title>
      <CardContent className="space-y-2">
        {actions.length === 0 && <Empty><CheckCircle2 className="h-4 w-4 text-emerald-600 inline mr-1" />Nothing pending — all clear.</Empty>}
        {actions.slice(0, 5).map((a) => {
          const s = SEV[a.severity];
          const Icon = s.icon;
          const target = a.to.startsWith("/") && !["/dsr", "/milestones", "/ra-bills", "/sc-bills", "/evm"].includes(a.to) ? a.to : base + a.to;
          const next = actionNextStep(a.id);
          return (
            <Link key={a.id} to={target as any} className={`block rounded-md border p-2 hover:bg-muted/40 transition-colors ${s.cls}`}>
              <div className="flex items-start gap-2">
                <Icon className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${a.severity === "high" ? "text-red-600" : a.severity === "medium" ? "text-amber-600" : "text-sky-600"}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium leading-tight">{a.title}</div>
                  <div className="text-[11px] text-muted-foreground line-clamp-1">{a.detail}</div>
                  {next && <div className="text-[11px] text-foreground/80 mt-0.5 line-clamp-2"><span className="text-primary font-medium">→ </span>{next}</div>}
                </div>
                <div className="text-right shrink-0">
                  <Badge variant="outline" className="text-[9px] px-1 py-0">{s.label}</Badge>
                  {a.date && <div className="text-[9px] text-muted-foreground mt-0.5">{format(new Date(a.date), "dd MMM")}</div>}
                </div>
              </div>
            </Link>
          );
        })}
        {actions.length > 5 && <div className="text-[11px] text-muted-foreground text-center">+{actions.length - 5} more</div>}
      </CardContent>
    </Card>
  );
}

const MS_STATUS: Record<string, { cls: string; label: string }> = {
  completed: { cls: "text-emerald-700 bg-emerald-500/10", label: "Completed" },
  in_progress: { cls: "text-sky-700 bg-sky-500/10", label: "In progress" },
  delayed: { cls: "text-red-700 bg-red-500/10", label: "Delayed" },
  pending: { cls: "text-slate-600 bg-slate-500/10", label: "Pending" },
};

function MilestonesCard({ bundle, base }: { bundle: ProjectBundle; base: string }) {
  const { t } = useLang();
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const rows = bundle.milestones.slice(0, 5);
  return (
    <Card>
      <Title icon={Flag} help="milestones" action={<ViewAll to={`${base}/milestones`} />}>Milestones</Title>
      <CardContent className="p-0 pb-2">
        {rows.length === 0 ? <div className="px-4"><Empty action={{ label: "Add milestones", to: `${base}/milestones` }}>No milestones yet. Add the main stages (e.g. Mobilization, Foundation, Structure, Finishing) with a target date and weight.</Empty></div> : (
          <table className="w-full text-xs">
            <thead><tr className="text-muted-foreground border-b"><th className="text-left font-medium px-4 py-1.5">{t("Milestone")}</th><th className="text-left font-medium py-1.5">{t("Target")}</th><th className="text-right font-medium px-4 py-1.5">{t("Status")}</th></tr></thead>
            <tbody>
              {rows.map((ms: any) => {
                const pct = Number(ms.completion_pct || 0);
                const key = pct >= 100 ? "completed" : ms.target_date && ms.target_date < todayIso ? "delayed" : pct > 0 ? "in_progress" : "pending";
                const st = MS_STATUS[key];
                return (
                  <tr key={ms.id} className="border-b last:border-0">
                    <td className="px-4 py-1.5"><div className="font-medium truncate max-w-[140px]">{ms.name}</div><Progress value={pct} className="h-1 mt-1 w-24" /></td>
                    <td className="py-1.5 whitespace-nowrap">{ms.target_date ? format(new Date(ms.target_date), "dd MMM yy") : "—"}</td>
                    <td className="px-4 py-1.5 text-right"><span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${st.cls}`}>{t(st.label)}{key !== "completed" && pct > 0 ? ` ${pct}%` : ""}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

function MilestoneListCard({ bundle }: { bundle: ProjectBundle }) {
  return (
    <Card>
      <Title icon={Flag}>Upcoming milestones</Title>
      <CardContent className="space-y-2 text-xs">
        {bundle.milestones.filter((ms: any) => Number(ms.completion_pct || 0) < 100).slice(0, 6).map((ms: any) => (
          <div key={ms.id} className="flex justify-between gap-2"><span className="truncate">{ms.name}</span><span className="text-muted-foreground whitespace-nowrap">{ms.target_date ? format(new Date(ms.target_date), "dd MMM yy") : "—"}</span></div>
        ))}
        {bundle.milestones.length === 0 && <Empty>No milestones yet.</Empty>}
      </CardContent>
    </Card>
  );
}

function WorkItemsCard({ m }: { m: ProjectMetrics }) {
  const { t } = useLang();
  const w = m.workItems;
  const data = [
    { name: "To Do", value: w.open, color: C.todo },
    { name: "In Progress", value: w.inProgress, color: C.prog },
    { name: "Review", value: w.review, color: C.review },
    { name: "Completed", value: w.closed, color: C.done },
  ];
  const pct = (n: number) => (w.total ? Math.round((n / w.total) * 100) : 0);
  return (
    <Card>
      <Title icon={ListChecks} help="work_items">Work Items Overview</Title>
      <CardContent className="px-4 flex items-center gap-3">
        <div className="h-[112px] w-[112px] shrink-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie data={w.total ? data.filter((d) => d.value > 0) : [{ name: "None", value: 1, color: C.todo }]} dataKey="value" innerRadius={38} outerRadius={54} paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}>
                {(w.total ? data.filter((d) => d.value > 0) : [{ color: C.todo }]).map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              {w.total > 0 && <Tooltip contentStyle={{ fontSize: 12 }} />}
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 grid place-items-center pointer-events-none">
            <div className="text-center"><div className="text-xl font-bold leading-none">{w.total}</div><div className="text-[9px] text-muted-foreground mt-0.5">{t("Total Items")}</div></div>
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
          {data.map((d) => (
            <div key={d.name} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-muted-foreground whitespace-nowrap"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color }} />{t(d.name)}</span>
              <span className="font-semibold tabular-nums whitespace-nowrap">{d.value} <span className="text-muted-foreground font-normal">· {pct(d.value)}%</span></span>
            </div>
          ))}
          <div className="pt-2 border-t text-[10px] text-muted-foreground leading-snug">Snags · RFIs · NCRs · Handover</div>
        </div>
      </CardContent>
    </Card>
  );
}

const LEVEL: Record<string, string> = {
  critical: "bg-red-500/15 text-red-700",
  high: "bg-orange-500/15 text-orange-700",
  medium: "bg-amber-500/15 text-amber-700",
  low: "bg-emerald-500/15 text-emerald-700",
};

function RisksCard({ risks }: { risks: ProjectMetrics["risks"] }) {
  const { t } = useLang();
  return (
    <Card>
      <Title icon={ShieldAlert} help="risks">Risk Register <span className="text-[10px] font-normal text-muted-foreground">(auto-detected)</span></Title>
      <CardContent className="p-0 pb-2">
        {risks.length === 0 ? <div className="px-4"><Empty><CheckCircle2 className="h-4 w-4 text-emerald-600 inline mr-1" />No active risks detected. Risks appear here automatically from schedule, cost, quality and safety data.</Empty></div> : (
          <table className="w-full text-xs">
            <thead><tr className="text-muted-foreground border-b"><th className="text-left font-medium px-4 py-1.5">{t("Risk")}</th><th className="font-medium py-1.5" title="Probability 1–5">{t("Prob")}</th><th className="font-medium py-1.5" title="Impact 1–5">{t("Impact")}</th><th className="font-medium py-1.5" title="Probability × Impact">{t("Score")}</th><th className="text-right font-medium px-4 py-1.5">{t("Level")}</th></tr></thead>
            <tbody>
              {risks.slice(0, 5).map((r) => (
                <tr key={r.id} className="border-b last:border-0 align-top" title={`${r.detail}${riskSuggestion(r.id) ? `\nSuggested: ${riskSuggestion(r.id)}` : ""}`}>
                  <td className="px-4 py-1.5"><div className="font-medium truncate max-w-[150px]">{r.title}</div><div className="text-[10px] text-muted-foreground truncate max-w-[150px]">{r.detail}</div>{riskSuggestion(r.id) && <div className="text-[10px] text-foreground/80 line-clamp-2 max-w-[150px]"><span className="text-primary">→ </span>{riskSuggestion(r.id)}</div>}</td>
                  <td className="text-center py-1.5">{r.probability}</td>
                  <td className="text-center py-1.5">{r.impact}</td>
                  <td className="text-center py-1.5 font-semibold">{r.score}</td>
                  <td className="px-4 py-1.5 text-right"><span className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${LEVEL[r.level]}`}>{r.level}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

function CollectionsCard({ m, base }: { m: ProjectMetrics; base: string }) {
  return (
    <Card>
      <Title icon={Receipt} help="billing" action={<ViewAll to={`${base}/ra-bills`} />}>Billing & Collections</Title>
      <CardContent className="space-y-2 text-sm">
        <Kv label="Gross billed (RA)" help="gross_billed" value={fmtCr(m.grossBilled)} sub={`${m.billingPct.toFixed(1)}% of contract`} />
        <Kv label="Retention held" help="retention_held" value={fmtCr(m.retentionHeld)} />
        <Kv label="Mobilization adv. recovered" help="mobilization" value={fmtCr(m.mobilizationRecovered)} sub={m.mobilizationReceived ? `of ${fmtCr(m.mobilizationReceived)} received` : undefined} />
        <Kv label="Invoiced (GST)" value={fmtCr(m.invoicedTotal)} />
        <Kv label="Collected" help="collection" value={fmtCr(m.collected)} tone="ok" />
        <Kv label="Outstanding" help="outstanding" value={fmtCr(m.outstanding)} tone={m.outstanding > 0 ? "warn" : "ok"} sub={m.overdueReceivables > 0 ? `${fmtCr(m.overdueReceivables)} overdue` : undefined} />
        <div className="pt-1"><Progress value={m.collectionPct} className="h-1.5" /><div className="text-[10px] text-muted-foreground text-right mt-0.5">{m.collectionPct.toFixed(0)}% collected</div></div>
      </CardContent>
    </Card>
  );
}

function Kv({ label, value, sub, tone, help }: { label: string; value: string; sub?: string; tone?: "ok" | "warn"; help?: string }) {
  const { t } = useLang();
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs text-muted-foreground inline-flex items-center gap-1">{t(label)}{help && <HelpTip k={help} />}</span>
      <span className="text-right"><span className={`font-mono text-xs font-semibold ${tone === "ok" ? "text-emerald-600" : tone === "warn" ? "text-amber-600" : ""}`}>{value}</span>{sub && <div className="text-[10px] text-muted-foreground">{sub}</div>}</span>
    </div>
  );
}

/* ================================================================== */
/* Row 4                                                               */
/* ================================================================== */

const KIND_CLS: Record<string, string> = {
  approved: "border-emerald-500/40 text-emerald-700", completed: "border-emerald-500/40 text-emerald-700", pass: "border-emerald-500/40 text-emerald-700", active: "border-emerald-500/40 text-emerald-700",
  submitted: "border-sky-500/40 text-sky-700", draft: "border-slate-500/40 text-slate-600",
  rework: "border-amber-500/40 text-amber-700", fail: "border-red-500/40 text-red-700", expired: "border-red-500/40 text-red-700",
};

function TimelineCard({ m, base }: { m: ProjectMetrics; base: string }) {
  return (
    <Card>
      <Title icon={CalendarDays} help="timeline">Project Timeline</Title>
      <CardContent>
        {m.siteTimeline.length === 0 ? <Empty action={{ label: "File a site report", to: `${base}/dsr` }}>No site events yet. Daily reports, inspections, toolbox talks and permits will appear here.</Empty> : (
          <ol className="relative border-l ml-2 space-y-3">
            {m.siteTimeline.map((e) => (
              <li key={e.id} className="ml-4">
                <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background" />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-muted-foreground">{format(new Date(e.ts), "dd MMM yyyy")}</div>
                    <div className="text-xs truncate">{e.text}</div>
                  </div>
                  <Badge variant="outline" className={`text-[9px] capitalize shrink-0 ${KIND_CLS[e.kind] ?? ""}`}>{e.kind}</Badge>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

const CAT_ICON: Record<Category, any> = {
  schedule: Flag, cost: Wallet, finance: Receipt, quality: ShieldAlert, safety: HardHat, site: ClipboardList, procurement: Truck, subcontract: FileSignature,
};

function ActivityCard({ activity }: { activity: ProjectMetrics["activity"] }) {
  return (
    <Card>
      <Title icon={History} help="activity">Recent Activity</Title>
      <CardContent className="space-y-2">
        {activity.length === 0 && <Empty>No activity yet. Bills, POs, work orders, NCRs and incidents will show here as they are recorded.</Empty>}
        {activity.map((a) => {
          const Icon = CAT_ICON[a.category] ?? History;
          const d = new Date(a.ts);
          return (
            <div key={a.id} className="flex items-start gap-2 border-b last:border-0 border-dashed pb-2 last:pb-0">
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><Icon className="h-3.5 w-3.5" /></div>
              <div className="min-w-0 flex-1">
                <div className="text-xs truncate">{a.text}</div>
                <div className="text-[10px] text-muted-foreground">{isNaN(d.getTime()) ? a.ts : `${format(d, "dd MMM HH:mm")} · ${formatDistanceToNowStrict(d, { addSuffix: true })}`}</div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

/* ================================================================== */
/* Row 5                                                               */
/* ================================================================== */

function SubcontractCard({ m, base }: { m: ProjectMetrics; base: string }) {
  return (
    <Card>
      <Title icon={FileSignature} help="subcontract" action={<ViewAll to={`${base}/work-orders`} />}>Subcontractors</Title>
      <CardContent className="space-y-2">
        <Kv label="Work orders" value={`${m.wo.active} active / ${m.wo.total}`} sub={`Awarded ${fmtCr(m.wo.value)}`} />
        <Kv label="Certified to date" value={fmtCr(m.wo.scCertified)} />
        <Kv label="Paid" value={fmtCr(m.wo.scPaid)} tone="ok" />
        <Kv label="Retention held" value={fmtCr(m.wo.scRetention)} />
        <Kv label="Back-charges" value={fmtCr(m.wo.backCharges)} tone={m.wo.backCharges > 0 ? "warn" : undefined} />
        <Kv label="Bills to certify" value={String(m.wo.pendingCertification)} tone={m.wo.pendingCertification ? "warn" : undefined} />
      </CardContent>
    </Card>
  );
}

function ProcurementCard({ m }: { m: ProjectMetrics }) {
  return (
    <Card>
      <Title icon={Truck} help="procurement" action={<ViewAll to="/procurement/po" />}>Procurement</Title>
      <CardContent className="space-y-2">
        <Kv label="Purchase orders" value={`${m.procurement.openPos} open / ${m.procurement.pos}`} sub={`Value ${fmtCr(m.procurement.poValue)}`} />
        <Kv label="Material invoiced" value={fmtCr(m.materialCost)} />
        <Kv label="Committed (PO − invoiced)" value={fmtCr(m.committedCost)} />
        <Kv label="Vendor invoices unpaid" value={String(m.procurement.invoicesUnpaid)} sub={fmtCr(m.procurement.invoicesUnpaidValue)} tone={m.procurement.invoicesUnpaid ? "warn" : undefined} />
        <Kv label="Indents pending" value={String(m.procurement.indentsPending)} tone={m.procurement.indentsPending ? "warn" : undefined} />
        <Kv label="Equipment / fuel" value={fmtCr(m.equipmentCost)} />
      </CardContent>
    </Card>
  );
}

function HseqCard({ bundle, m }: { bundle: ProjectBundle; m: ProjectMetrics }) {
  const todayIso = format(new Date(), "yyyy-MM-dd");
  const lastTbt = bundle.toolbox[0];
  return (
    <Card>
      <Title icon={ShieldCheck} help="hseq" action={<ViewAll to="/hse" />}>HSE & Quality</Title>
      <CardContent className="space-y-2">
        <Kv label="Incidents" value={`${m.openIncidents} open / ${bundle.incidents.length}`} tone={m.openIncidents ? "warn" : "ok"} />
        <Kv label="Permits to work" value={`${m.activePermits} active`} sub={m.expiringPermits ? `${m.expiringPermits} expiring within 7 days` : undefined} tone={m.expiringPermits ? "warn" : undefined} />
        <Kv label="Toolbox talks" value={String(bundle.toolbox.length)} sub={lastTbt ? `Last: ${format(new Date(lastTbt.talk_date), "dd MMM")} · ${lastTbt.topic}` : "None recorded"} />
        <Kv label="QA inspections" value={String(bundle.inspections.length)} sub={m.inspectionPassPct == null ? undefined : `${m.inspectionPassPct}% pass rate`} />
        <Kv label="NCRs" value={`${m.openNcrs} open / ${bundle.ncrs.length}`} sub={bundle.ncrs.some((n: any) => n.target_close_date && n.target_close_date < todayIso && !["closed", "rejected"].includes(n.status)) ? "Some past target close date" : undefined} tone={m.openNcrs ? "warn" : "ok"} />
        <Kv label="Drawings registered" value={String(bundle.drawings)} />
      </CardContent>
    </Card>
  );
}

/* ================================================================== */
/* Row 6: registers (kept from the original overview)                 */
/* ================================================================== */

function RegistersCard({ bundle }: { bundle: ProjectBundle }) {
  return (
    <Card>
      <Title icon={ClipboardList}>Site Registers</Title>
      <CardContent>
        <Tabs defaultValue="dsr">
          <TabsList>
            <TabsTrigger value="dsr">Site Reports ({bundle.dsr.length})</TabsTrigger>
            <TabsTrigger value="snags">Snags ({bundle.snags.length})</TabsTrigger>
            <TabsTrigger value="rfis">RFIs ({bundle.rfis.length})</TabsTrigger>
            <TabsTrigger value="ncrs">NCRs ({bundle.ncrs.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="dsr" className="mt-3">
            <ResponsiveTable rows={bundle.dsr.slice(0, 10)} rowKey={(r: any) => r.id} empty="No site reports." columns={[
              { key: "date", header: "Date", cell: (r: any) => r.report_date },
              { key: "mp", header: "Manpower", cell: (r: any) => (r.manpower && typeof r.manpower === "object" ? Object.values(r.manpower).reduce((s: number, v: any) => s + (Number(v) || 0), 0) : Number(r.manpower ?? 0)) },
              { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
              { key: "work", header: "Work done", cell: (r: any) => <span className="text-xs line-clamp-2">{r.work_done ?? "—"}</span>, hideOnMobile: true },
            ]} />
          </TabsContent>
          <TabsContent value="snags" className="mt-3">
            <ResponsiveTable rows={bundle.snags.slice(0, 10)} rowKey={(r: any) => r.id} empty="No snags." columns={[
              { key: "title", header: "Title", cell: (r: any) => <div className="font-medium">{r.title}</div> },
              { key: "sev", header: "Severity", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.severity}</Badge> },
              { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{String(r.status).replace("_", " ")}</Badge> },
              { key: "when", header: "Raised", cell: (r: any) => <span className="text-xs">{format(new Date(r.created_at), "dd MMM")}</span>, hideOnMobile: true },
            ]} />
          </TabsContent>
          <TabsContent value="rfis" className="mt-3">
            <ResponsiveTable rows={bundle.rfis.slice(0, 10)} rowKey={(r: any) => r.id} empty="No RFIs." columns={[
              { key: "no", header: "RFI #", cell: (r: any) => <span className="font-mono text-xs">{r.rfi_no ?? r.id.slice(0, 8)}</span> },
              { key: "subj", header: "Subject", cell: (r: any) => r.subject ?? "—" },
              { key: "pri", header: "Priority", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.priority ?? "normal"}</Badge>, hideOnMobile: true },
              { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.status ?? "open"}</Badge> },
            ]} />
          </TabsContent>
          <TabsContent value="ncrs" className="mt-3">
            <ResponsiveTable rows={bundle.ncrs.slice(0, 10)} rowKey={(r: any) => r.id} empty="No NCRs." columns={[
              { key: "no", header: "NCR #", cell: (r: any) => <span className="font-mono text-xs">{r.ncr_no ?? r.id.slice(0, 8)}</span> },
              { key: "desc", header: "Description", cell: (r: any) => <span className="text-xs line-clamp-1">{r.description}</span> },
              { key: "sev", header: "Severity", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.severity}</Badge> },
              { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
              { key: "target", header: "Target close", cell: (r: any) => r.target_close_date ?? "—", hideOnMobile: true },
            ]} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

