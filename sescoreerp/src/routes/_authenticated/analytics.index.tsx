import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  TrendingUp, TrendingDown, Wallet, FileText, HardHat, Boxes,
  AlertTriangle, Receipt, Users, ShieldAlert, ShoppingCart, Coins, Clock, Loader2, Lock, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtCompactINR } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from "recharts";

export const Route = createFileRoute("/_authenticated/analytics/")({ component: ExecDashboard });

function KPI({ label, value, icon: Icon, tone = "default", hint }: {
  label: string; value: string | number; icon: any; tone?: string; hint?: string;
}) {
  const tones: Record<string, string> = {
    default: "bg-primary/10 text-primary",
    success: "bg-emerald-500/10 text-emerald-600",
    warning: "bg-amber-500/10 text-amber-600",
    danger: "bg-red-500/10 text-red-600",
    info: "bg-sky-500/10 text-sky-600",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
            <p className="text-2xl font-bold mt-1.5 truncate">{value}</p>
            {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
          </div>
          <div className={`p-2 rounded-lg shrink-0 ${tones[tone]}`}><Icon className="w-5 h-5" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

function ExecDashboard() {
  const { hasRole, loading: authLoading } = useAuth();
  const allowed = hasRole(["super_admin", "admin", "accounts", "project_manager"]);

  const { data, isLoading } = useQuery({
    queryKey: ["exec-dashboard"],
    enabled: allowed,
    queryFn: async () => {
      const yearStart = new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10);
      const today = new Date().toISOString().slice(0, 10);

      const [
        ar, ap, arYtd, apYtd, projects, tenders, overdueAR, overdueAP, items,
        empCount, openIncidents, openPOs, raPipeline, retention, projectsValue, lastPayroll,
      ] = await Promise.all([
        supabase.from("gst_invoices").select("total,paid_amount").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,status"),
        supabase.from("gst_invoices").select("total,invoice_date").gte("invoice_date", yearStart),
        supabase.from("vendor_invoices").select("total_amount,invoice_date").gte("invoice_date", yearStart),
        supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("tenders").select("id", { count: "exact", head: true }).in("status", ["identified", "in_review", "bid_prep", "submitted"]),
        supabase.from("gst_invoices").select("total,paid_amount").lt("due_date", today).neq("status", "paid"),
        supabase.from("vendor_invoices").select("total_amount").lt("due_date", today).neq("status", "paid"),
        supabase.from("inventory_items").select("current_stock,min_stock").limit(2000),
        supabase.from("employees").select("id", { count: "exact", head: true }).eq("employment_status", "active"),
        supabase.from("hse_incidents").select("id,severity").not("status", "eq", "closed"),
        supabase.from("purchase_orders").select("grand_total,total_amount").in("status", ["approved", "sent", "partial"]),
        supabase.from("ra_bills").select("net_payable,gross_value,amount").eq("status", "approved").is("invoice_id", null),
        supabase.from("ra_bills").select("retention_amount"),
        supabase.from("projects").select("contract_value,progress_pct").eq("status", "active"),
        supabase.from("payroll_runs").select("total_net,period_year,period_month,status").order("period_year", { ascending: false }).order("period_month", { ascending: false }).limit(1),
      ]);

      const arOut = (ar.data || []).reduce((s, r: any) => s + (Number(r.total || 0) - Number(r.paid_amount || 0)), 0);
      const apOut = (ap.data || []).filter((r: any) => r.status !== "paid").reduce((s, r: any) => s + Number(r.total_amount || 0), 0);
      const ytdRev = (arYtd.data || []).reduce((s, r: any) => s + Number(r.total || 0), 0);
      const ytdSp = (apYtd.data || []).reduce((s, r: any) => s + Number(r.total_amount || 0), 0);
      const oAR = (overdueAR.data || []).reduce((s, r: any) => s + (Number(r.total || 0) - Number(r.paid_amount || 0)), 0);
      const oAP = (overdueAP.data || []).reduce((s, r: any) => s + Number(r.total_amount || 0), 0);
      const lowStock = (items.data || []).filter((r: any) => Number(r.min_stock || 0) > 0 && Number(r.current_stock || 0) <= Number(r.min_stock)).length;

      const incidents = openIncidents.data || [];
      const incidentsHigh = incidents.filter((i: any) => ["high", "critical"].includes(i.severity)).length;

      const openPOValue = (openPOs.data || []).reduce((s, r: any) => s + Number(r.grand_total ?? r.total_amount ?? 0), 0);
      const raPipelineValue = (raPipeline.data || []).reduce((s, r: any) => s + Number(r.net_payable ?? r.gross_value ?? r.amount ?? 0), 0);
      const retentionHeld = (retention.data || []).reduce((s, r: any) => s + Number(r.retention_amount || 0), 0);

      const portfolioValue = (projectsValue.data || []).reduce((s, p: any) => s + Number(p.contract_value || 0), 0);
      const portfolioProgress = projectsValue.data?.length
        ? Math.round((projectsValue.data as any[]).reduce((s, p) => s + Number(p.progress_pct || 0), 0) / projectsValue.data.length)
        : 0;

      const lastRun = lastPayroll.data?.[0] as any | undefined;

      // Monthly revenue/spend last 6 months
      const months: Record<string, { rev: number; spend: number }> = {};
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months[d.toISOString().slice(0, 7)] = { rev: 0, spend: 0 };
      }
      (arYtd.data || []).forEach((r: any) => {
        const k = (r.invoice_date || "").slice(0, 7);
        if (months[k]) months[k].rev += Number(r.total || 0);
      });
      (apYtd.data || []).forEach((r: any) => {
        const k = (r.invoice_date || "").slice(0, 7);
        if (months[k]) months[k].spend += Number(r.total_amount || 0);
      });
      const revByMonth = Object.entries(months).map(([month, v]) => ({ month, ...v }));

      return {
        arOut, apOut, ytdRev, ytdSp, oAR, oAP, lowStock,
        activeProjects: projects.count || 0,
        liveTenders: tenders.count || 0,
        activeEmployees: empCount.count || 0,
        openIncidents: incidents.length,
        incidentsHigh,
        openPOValue,
        raPipelineValue,
        retentionHeld,
        portfolioValue,
        portfolioProgress,
        lastRun,
        revByMonth,
      };
    },
  });

  if (authLoading) return <div className="text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Checking access…</div>;
  if (!allowed) {
    return (
      <Card>
        <CardContent className="p-10 text-center">
          <Lock className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
          <div className="font-semibold">Restricted</div>
          <div className="text-sm text-muted-foreground mt-1">Executive analytics are visible to admins, project managers, and accounts only.</div>
        </CardContent>
      </Card>
    );
  }
  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        {[0, 1, 2, 3].map((s) => (
          <section key={s} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
            </div>
          </section>
        ))}
        <Skeleton className="h-64" />
      </div>
    );
  }

  const k = data;
  const collectionEff = k.ytdRev > 0 ? Math.round(((k.ytdRev - k.arOut) / k.ytdRev) * 100) : 0;

  const exportCsv = () => {
    const kpis: [string, string, number | string][] = [
      ["Finance", "AR Outstanding", k.arOut],
      ["Finance", "AP Outstanding", k.apOut],
      ["Finance", "YTD Revenue", k.ytdRev],
      ["Finance", "YTD Spend", k.ytdSp],
      ["Finance", "Overdue AR", k.oAR],
      ["Finance", "Overdue AP", k.oAP],
      ["Finance", "Net Working Capital", k.arOut - k.apOut],
      ["Finance", "Collection Efficiency %", collectionEff],
      ["Project execution", "Active Projects", k.activeProjects],
      ["Project execution", "Active Portfolio Value", k.portfolioValue],
      ["Project execution", "Avg Portfolio Progress %", k.portfolioProgress],
      ["Project execution", "RA Bill Pipeline", k.raPipelineValue],
      ["Project execution", "Retention Held", k.retentionHeld],
      ["Procurement & Inventory", "Open PO Value", k.openPOValue],
      ["Procurement & Inventory", "Low Stock Items", k.lowStock],
      ["Procurement & Inventory", "Live Tenders", k.liveTenders],
      ["Procurement & Inventory", "Last Payroll Net", k.lastRun ? Number(k.lastRun.total_net || 0) : 0],
      ["People & Safety", "Active Employees", k.activeEmployees],
      ["People & Safety", "Open HSE Incidents", k.openIncidents],
      ["People & Safety", "High/Critical Incidents", k.incidentsHigh],
    ];
    const lines = ["Section,Metric,Value"];
    kpis.forEach(([s, m, v]) => lines.push(`"${s}","${m}",${typeof v === "number" ? Math.round(v) : `"${v}"`}`));
    lines.push("");
    lines.push("Month,Revenue,Spend");
    k.revByMonth.forEach((r) => lines.push(`${r.month},${Math.round(r.rev)},${Math.round(r.spend)}`));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `exec-dashboard-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-4 w-4 mr-1" /> Export CSV
        </Button>
      </div>
      {/* ===== Finance ===== */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Finance</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="AR Outstanding" value={fmtCompactINR(k.arOut)} icon={Wallet} tone="info" />
          <KPI label="AP Outstanding" value={fmtCompactINR(k.apOut)} icon={Wallet} tone="warning" />
          <KPI label="YTD Revenue" value={fmtCompactINR(k.ytdRev)} icon={TrendingUp} tone="success" />
          <KPI label="YTD Spend" value={fmtCompactINR(k.ytdSp)} icon={TrendingDown} />
          <KPI label="Overdue AR" value={fmtCompactINR(k.oAR)} icon={AlertTriangle} tone="danger" />
          <KPI label="Overdue AP" value={fmtCompactINR(k.oAP)} icon={AlertTriangle} tone="danger" />
          <KPI label="Net Working Capital" value={fmtCompactINR(k.arOut - k.apOut)} icon={Coins} tone={k.arOut - k.apOut >= 0 ? "success" : "danger"} hint="AR − AP" />
          <KPI label="Collection Efficiency" value={`${collectionEff}%`} icon={Receipt} tone="info" hint="(YTD Rev − AR) / YTD Rev" />
        </div>
      </section>

      {/* ===== Project execution ===== */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Project execution</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="Active Projects" value={k.activeProjects} icon={HardHat} tone="info" hint={`Avg progress ${k.portfolioProgress}%`} />
          <KPI label="Active Portfolio Value" value={fmtCompactINR(k.portfolioValue)} icon={TrendingUp} tone="default" />
          <KPI label="RA Bill Pipeline" value={fmtCompactINR(k.raPipelineValue)} icon={FileText} tone="warning" hint="Approved, awaiting invoicing" />
          <KPI label="Retention Held" value={fmtCompactINR(k.retentionHeld)} icon={Coins} tone="muted" />
        </div>
      </section>

      {/* ===== Procurement & Inventory ===== */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Procurement & Inventory</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="Open PO Value" value={fmtCompactINR(k.openPOValue)} icon={ShoppingCart} tone="warning" hint="Approved / sent / partial" />
          <KPI label="Low Stock Items" value={k.lowStock} icon={Boxes} tone={k.lowStock > 0 ? "warning" : "success"} />
          <KPI label="Live Tenders" value={k.liveTenders} icon={FileText} />
          <KPI label="Last Payroll Net" value={k.lastRun ? fmtCompactINR(Number(k.lastRun.total_net || 0)) : "—"} icon={Coins} tone="muted"
            hint={k.lastRun ? `${k.lastRun.period_year}-${String(k.lastRun.period_month).padStart(2, "0")} · ${k.lastRun.status}` : "No runs yet"} />
        </div>
      </section>

      {/* ===== People & Safety ===== */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">People & Safety</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="Active Employees" value={k.activeEmployees} icon={Users} tone="info" />
          <KPI label="Open HSE Incidents" value={k.openIncidents} icon={ShieldAlert} tone={k.incidentsHigh > 0 ? "danger" : k.openIncidents > 0 ? "warning" : "success"}
            hint={k.incidentsHigh > 0 ? `${k.incidentsHigh} high/critical` : "No high-severity"} />
          <KPI label="Days into FY" value={Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / 86400000)} icon={Clock} />
        </div>
      </section>

      <Card>
        <CardHeader><CardTitle>Revenue vs Spend (Last 6 months)</CardTitle></CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={k.revByMonth} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => fmtCompactINR(Number(v))} tick={{ fontSize: 12 }} width={70} />
                <Tooltip
                  formatter={(v: any) => fmtCompactINR(Number(v))}
                  contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="rev" name="Revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="spend" name="Spend" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
