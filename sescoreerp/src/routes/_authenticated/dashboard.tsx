import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import {
  FileText, HardHat, Wallet, Users, AlertTriangle, TrendingUp, Boxes, Receipt, Sparkles, Loader2,
  ClipboardList, Truck, ShieldCheck, Wrench, CalendarCheck, Banknote, UserCog, FileSpreadsheet,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { aiScoreUnscoredTenders } from "@/lib/tenders.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

const TENDER_VIEWERS: AppRole[] = ["super_admin", "admin", "tender_manager", "director"];

function KPI({ label, value, icon: Icon, hint, tone = "default", to }: {
  label: string; value: string | number; icon: any; hint?: string;
  tone?: "default" | "success" | "warning" | "info"; to?: string;
}) {
  const tones: Record<string, string> = {
    default: "bg-primary/10 text-primary",
    success: "bg-emerald-500/10 text-emerald-600",
    warning: "bg-amber-500/10 text-amber-600",
    info: "bg-sky-500/10 text-sky-600",
  };
  const inner = (
    <Card className={to ? "hover:border-primary/40 transition-colors cursor-pointer" : ""}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <p className="text-2xl font-bold mt-1.5">{value}</p>
            {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
          </div>
          <div className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
  return to ? <Link to={to as any}>{inner}</Link> : inner;
}

interface AiTender {
  id: string;
  title: string;
  portal: string | null;
  estimated_value: number | null;
  submission_deadline: string | null;
  ai_eligibility_score: number | null;
  ai_win_probability: number | null;
  ai_summary: string | null;
  ai_red_flags: any;
}

function scoreTone(n: number | null) {
  if (n == null) return "bg-muted text-muted-foreground";
  if (n >= 70) return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (n >= 40) return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  return "bg-rose-500/15 text-rose-700 dark:text-rose-400";
}

function fmtINR(n: number | null) {
  if (!n) return "—";
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
}

function Dashboard() {
  const { profile, roles, hasRole } = useAuth();
  const canViewTenders = hasRole(TENDER_VIEWERS);
  const primaryRole = useMemo<AppRole>(() => {
    const order: AppRole[] = [
      "super_admin","admin","director","tender_manager","project_manager",
      "purchase_manager","accounts","hr","store_keeper","site_engineer","employee","vendor",
    ];
    return order.find((r) => roles.includes(r)) ?? "employee";
  }, [roles]);

  return (
    <div>
      <PageHeader
        title={`Welcome${profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}`}
        subtitle={subtitleFor(primaryRole)}
        action={<div className="flex gap-2 flex-wrap">{roles.map((r) => <Badge key={r} variant="secondary" className="capitalize">{r.replace("_", " ")}</Badge>)}</div>}
      />

      <RoleDashboard role={primaryRole} />

      {canViewTenders && <TenderPipelineCard />}
    </div>
  );
}

function subtitleFor(role: AppRole): string {
  switch (role) {
    case "super_admin":
    case "admin": return "Live snapshot of SES Projects across every department.";
    case "director": return "Executive overview — financial health & project portfolio.";
    case "tender_manager": return "Your tender pipeline, EMDs and bid calendar at a glance.";
    case "project_manager": return "Your projects, sites, DSRs and pending approvals.";
    case "purchase_manager": return "Indents awaiting RFQ, open POs and vendor performance.";
    case "accounts": return "Receivables, payables, GST and approvals queue.";
    case "hr": return "Attendance, leaves, payroll status and people operations.";
    case "store_keeper": return "Inbound GRNs, transfers, stock counts and reorder alerts.";
    case "site_engineer": return "Today's DSR, RFIs, snags and material indents from site.";
    case "vendor": return "Your RFQs, POs and invoice status.";
    default: return "Your day at SES Projects.";
  }
}

/* ---------------- Role-specific blocks ---------------- */

function RoleDashboard({ role }: { role: AppRole }) {
  switch (role) {
    case "super_admin":
    case "admin":
    case "director": return <AdminOverview />;
    case "tender_manager": return <TenderManagerView />;
    case "project_manager": return <ProjectManagerView />;
    case "purchase_manager": return <PurchaseManagerView />;
    case "accounts": return <AccountsView />;
    case "hr": return <HrView />;
    case "store_keeper": return <StoreKeeperView />;
    case "site_engineer": return <SiteEngineerView />;
    default: return <EmployeeView />;
  }
}

function useCounts(queries: { key: string; table: string; filter?: (q: any) => any }[]) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    Promise.all(queries.map(async (q) => {
      let qb: any = supabase.from(q.table as any).select("*", { count: "exact", head: true });
      if (q.filter) qb = q.filter(qb);
      const { count } = await qb;
      return [q.key, count ?? 0] as const;
    })).then((rs) => setCounts(Object.fromEntries(rs))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return counts;
}

function AdminOverview() {
  const today = new Date().toISOString().slice(0, 10);
  const c = useCounts([
    { key: "tenders", table: "tenders" },
    { key: "projects", table: "projects" },
    { key: "employees", table: "employees" },
    { key: "invoices", table: "invoices" },
    { key: "vendors", table: "vendors" },
    { key: "attendance", table: "attendance", filter: (q) => q.eq("attendance_date", today) },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
      <KPI label="Active tenders" value={c.tenders ?? 0} icon={FileText} tone="info" to="/tenders" />
      <KPI label="Live projects" value={c.projects ?? 0} icon={HardHat} tone="success" to="/projects" />
      <KPI label="Employees" value={c.employees ?? 0} icon={Users} to="/hrms/employees" />
      <KPI label="Open invoices" value={c.invoices ?? 0} icon={Receipt} tone="warning" to="/finance/sales-invoices" />
      <KPI label="Vendors" value={c.vendors ?? 0} icon={Boxes} tone="info" to="/vendors" />
      <KPI label="Today's attendance" value={c.attendance ?? 0} icon={TrendingUp} tone="success" to="/hrms/attendance" />
    </div>
  );
}

function TenderManagerView() {
  const c = useCounts([
    { key: "tenders", table: "tenders" },
    { key: "submitted", table: "tenders", filter: (q) => q.eq("status", "submitted") },
    { key: "won", table: "tenders", filter: (q) => q.eq("status", "awarded") },
    { key: "leads", table: "leads", filter: (q) => q.in("status", ["new","contacted","qualified"]) },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="Active tenders" value={c.tenders ?? 0} icon={FileText} tone="info" to="/tenders" />
      <KPI label="Submitted bids" value={c.submitted ?? 0} icon={ClipboardList} tone="warning" to="/tenders" />
      <KPI label="Awarded" value={c.won ?? 0} icon={ShieldCheck} tone="success" to="/tenders" />
      <KPI label="Open leads" value={c.leads ?? 0} icon={Users} to="/crm/leads" />
    </div>
  );
}

function ProjectManagerView() {
  const c = useCounts([
    { key: "projects", table: "projects" },
    { key: "indents", table: "indents", filter: (q) => q.eq("status", "pending") },
    { key: "snags", table: "snags", filter: (q) => q.neq("status", "closed") },
    { key: "rfis", table: "rfis", filter: (q) => q.eq("status", "open") },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="My projects" value={c.projects ?? 0} icon={HardHat} tone="success" to="/projects" />
      <KPI label="Indents to approve" value={c.indents ?? 0} icon={ClipboardList} tone="warning" to="/procurement/indents" />
      <KPI label="Open snags" value={c.snags ?? 0} icon={AlertTriangle} tone="warning" to="/snags" />
      <KPI label="Open RFIs" value={c.rfis ?? 0} icon={FileText} to="/field/rfis" />
    </div>
  );
}

function PurchaseManagerView() {
  const c = useCounts([
    { key: "indents", table: "indents", filter: (q) => q.eq("status", "pending") },
    { key: "rfqs", table: "rfqs", filter: (q) => q.eq("status", "open") },
    { key: "po", table: "purchase_orders", filter: (q) => q.in("status", ["pending","approved"]) },
    { key: "grn", table: "grns", filter: (q) => q.eq("status", "pending") },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="Pending indents" value={c.indents ?? 0} icon={ClipboardList} tone="warning" to="/procurement/indents" />
      <KPI label="Open RFQs" value={c.rfqs ?? 0} icon={FileText} tone="info" to="/procurement/rfqs" />
      <KPI label="Active POs" value={c.po ?? 0} icon={Truck} tone="success" to="/procurement/po" />
      <KPI label="GRNs to verify" value={c.grn ?? 0} icon={Boxes} to="/procurement/grn" />
    </div>
  );
}

function AccountsView() {
  const c = useCounts([
    { key: "ar", table: "invoices", filter: (q) => q.neq("status", "paid") },
    { key: "ap", table: "vendor_invoices", filter: (q) => q.neq("status", "paid") },
    { key: "variance", table: "approval_requests", filter: (q) => q.eq("entity_type", "vendor_invoice_variance").eq("status", "pending") },
    { key: "payroll", table: "payroll_runs", filter: (q) => q.eq("status", "pending_approval") },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="Receivables" value={c.ar ?? 0} icon={Receipt} tone="warning" to="/finance/aging" />
      <KPI label="Payables" value={c.ap ?? 0} icon={Banknote} tone="info" to="/finance/bills" />
      <KPI label="Variance approvals" value={c.variance ?? 0} icon={AlertTriangle} tone="warning" to="/procurement/variance-approvals" />
      <KPI label="Payroll approvals" value={c.payroll ?? 0} icon={Wallet} to="/hrms/payroll/approvals" />
    </div>
  );
}

function HrView() {
  const today = new Date().toISOString().slice(0, 10);
  const c = useCounts([
    { key: "emp", table: "employees" },
    { key: "att", table: "attendance", filter: (q) => q.eq("attendance_date", today) },
    { key: "leave", table: "leave_requests", filter: (q) => q.eq("status", "pending") },
    { key: "expense", table: "expense_claims", filter: (q) => q.eq("status", "submitted") },
  ]);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="Employees" value={c.emp ?? 0} icon={Users} to="/hrms/employees" />
      <KPI label="Today's attendance" value={c.att ?? 0} icon={CalendarCheck} tone="success" to="/hrms/attendance" />
      <KPI label="Leaves to approve" value={c.leave ?? 0} icon={AlertTriangle} tone="warning" to="/hrms/leave" />
      <KPI label="Expense claims" value={c.expense ?? 0} icon={Receipt} to="/hrms/expense-claims" />
    </div>
  );
}

function StoreKeeperView() {
  const c = useCounts([
    { key: "grn", table: "grns", filter: (q) => q.eq("status", "pending") },
    { key: "transfers", table: "stock_transfers", filter: (q) => q.eq("status", "in_transit") },
    { key: "indents", table: "stores_indents", filter: (q) => q.eq("status", "open") },
  ]);
  const [reorder, setReorder] = useState(0);
  useEffect(() => {
    supabase.from("inventory_items").select("current_stock, min_stock").then(({ data }) => {
      const n = (data ?? []).filter((r: any) =>
        Number(r.current_stock ?? 0) <= Number(r.min_stock ?? 0)
      ).length;
      setReorder(n);
    });
  }, []);
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="Pending GRNs" value={c.grn ?? 0} icon={Boxes} tone="warning" to="/procurement/grn" />
      <KPI label="In-transit transfers" value={c.transfers ?? 0} icon={Truck} tone="info" to="/inventory/transfers" />
      <KPI label="Reorder alerts" value={reorder} icon={AlertTriangle} tone="warning" to="/inventory/reorder" />
      <KPI label="Stores indents" value={c.indents ?? 0} icon={ClipboardList} to="/inventory/stores-indents" />
    </div>
  );
}


function SiteEngineerView() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="My day" value="Open" icon={CalendarCheck} tone="success" to="/hrms/my-day" />
      <KPI label="Today's DSR" value="Submit" icon={FileSpreadsheet} tone="info" to="/dsr/offline" />
      <KPI label="Open RFIs" value="View" icon={FileText} to="/field/rfis" />
      <KPI label="Snags" value="Track" icon={AlertTriangle} tone="warning" to="/snags" />
    </div>
  );
}

function EmployeeView() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      <KPI label="My day" value="Open" icon={CalendarCheck} tone="success" to="/hrms/my-day" />
      <KPI label="My payslips" value="View" icon={Wallet} to="/hrms/my-payslips" />
      <KPI label="Expense claims" value="Submit" icon={Receipt} tone="info" to="/hrms/expense-claims" />
      <KPI label="Helpdesk" value="Ask HR" icon={UserCog} to="/hrms/helpdesk" />
    </div>
  );
}

/* ---------------- Tender pipeline (gated) ---------------- */

function TenderPipelineCard() {
  const [aiTenders, setAiTenders] = useState<AiTender[]>([]);
  const [unscoredCount, setUnscoredCount] = useState(0);
  const [scoring, setScoring] = useState(false);
  const scoreFn = useServerFn(aiScoreUnscoredTenders);

  async function load() {
    const [{ data: list }, { count }] = await Promise.all([
      supabase
        .from("tenders")
        .select("id,title,portal,estimated_value,submission_deadline,ai_eligibility_score,ai_win_probability,ai_summary,ai_red_flags")
        .not("ai_win_probability", "is", null)
        .order("ai_win_probability", { ascending: false })
        .limit(5),
      supabase.from("tenders").select("*", { count: "exact", head: true }).is("ai_win_probability", null),
    ]);
    setAiTenders((list ?? []) as AiTender[]);
    setUnscoredCount(count ?? 0);
  }

  useEffect(() => { load(); }, []);

  async function runScore() {
    setScoring(true);
    try {
      const r: any = await scoreFn({ data: { limit: Math.min(unscoredCount || 5, 10) } });
      toast.success(`AI scored ${r.processed} tender${r.processed === 1 ? "" : "s"}`);
      await load();
    } catch (e: any) {
      toast.error(e.message ?? "Scoring failed");
    } finally {
      setScoring(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> AI Tender Pipeline
          </CardTitle>
          <div className="flex items-center gap-2">
            {unscoredCount > 0 && <Badge variant="outline" className="text-xs">{unscoredCount} unscored</Badge>}
            <Button size="sm" variant="outline" onClick={runScore} disabled={scoring || unscoredCount === 0}>
              {scoring ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Sparkles className="h-3 w-3 mr-1" />}
              Score now
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {aiTenders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No AI-scored tenders yet. {unscoredCount > 0 ? "Click \"Score now\" to analyze them." : "Scrape some tenders first from Portal Setup."}
            </p>
          ) : (
            aiTenders.map((t) => {
              const flags = Array.isArray(t.ai_red_flags) ? t.ai_red_flags : [];
              return (
                <Link key={t.id} to="/tenders/$tenderId" params={{ tenderId: t.id }} className="block group">
                  <div className="rounded-lg border p-3 hover:bg-muted/40 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate group-hover:text-primary">{t.title}</div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2 mt-0.5">
                          <span>{t.portal ?? "—"}</span>
                          <span>•</span>
                          <span>{fmtINR(t.estimated_value)}</span>
                          {t.submission_deadline && (<><span>•</span><span>Due {new Date(t.submission_deadline).toLocaleDateString()}</span></>)}
                        </div>
                        {t.ai_summary && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{t.ai_summary}</p>}
                        {flags.length > 0 && (
                          <div className="flex items-start gap-1 mt-1.5">
                            <AlertTriangle className="h-3 w-3 text-amber-600 shrink-0 mt-0.5" />
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 line-clamp-1">{flags.slice(0, 2).join(" • ")}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1.5 items-end shrink-0 w-32">
                        <div className={`text-xs px-2 py-0.5 rounded-full font-medium ${scoreTone(t.ai_win_probability)}`}>
                          Win {t.ai_win_probability ?? "—"}%
                        </div>
                        <div className="w-full">
                          <div className="text-[10px] text-muted-foreground mb-0.5">Eligibility {t.ai_eligibility_score ?? "—"}%</div>
                          <Progress value={t.ai_eligibility_score ?? 0} className="h-1" />
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
          <div className="pt-1">
            <Button size="sm" variant="ghost" asChild>
              <Link to="/tenders">View all tenders →</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Wrench className="h-4 w-4" /> Quick links</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Link to="/tenders/portals" className="block hover:text-primary">→ Portal setup</Link>
          <Link to="/tenders/calendar" className="block hover:text-primary">→ Tender calendar</Link>
          <Link to="/tenders/emd" className="block hover:text-primary">→ EMD tracker</Link>
          <Link to="/tenders/kpi" className="block hover:text-primary">→ Win-rate KPIs</Link>
        </CardContent>
      </Card>
    </div>
  );
}
