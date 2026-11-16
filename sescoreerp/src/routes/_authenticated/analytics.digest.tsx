import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtCompactINR } from "@/lib/format";
import {
  TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, Minus,
  Wallet, Receipt, FileText, HardHat, Boxes, ShoppingCart, Users,
  ShieldAlert, AlertTriangle, Clock, ShieldCheck, Printer, Download,
  Loader2, Lock, ChevronRight, CalendarRange,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine,
} from "recharts";

export const Route = createFileRoute("/_authenticated/analytics/digest")({ component: WeeklyDigest });

// ---------- Date helpers (Mon-Sun ISO weeks) ----------
function startOfWeekMon(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay(); // 0=Sun..6=Sat
  const diff = (day + 6) % 7; // days since Monday
  x.setDate(x.getDate() - diff);
  return x;
}
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function iso(d: Date) { return d.toISOString().slice(0, 10); }
function fmtDate(d: Date) {
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtINR(n: number) {
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

interface Delta { curr: number; prev: number; }
function deltaPct(d: Delta) {
  if (d.prev === 0) return d.curr === 0 ? 0 : 100;
  return Math.round(((d.curr - d.prev) / Math.abs(d.prev)) * 100);
}

function DeltaBadge({ d, invert = false }: { d: Delta; invert?: boolean }) {
  const pct = deltaPct(d);
  const up = pct > 0;
  const down = pct < 0;
  // invert=true means "down is good" (e.g., outstanding AR shrinking)
  const good = invert ? down : up;
  const bad = invert ? up : down;
  const tone = pct === 0 ? "text-muted-foreground" : good ? "text-emerald-600" : bad ? "text-red-600" : "text-muted-foreground";
  const Icon = pct === 0 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${tone}`}>
      <Icon className="h-3 w-3" /> {Math.abs(pct)}%
    </span>
  );
}

function KpiTile({ label, d, invert, icon: Icon, tone = "default", money = true }: {
  label: string; d: Delta; invert?: boolean; icon: any; tone?: string; money?: boolean;
}) {
  const tones: Record<string, string> = {
    default: "bg-primary/10 text-primary",
    success: "bg-emerald-500/10 text-emerald-600",
    warning: "bg-amber-500/10 text-amber-600",
    danger: "bg-red-500/10 text-red-600",
    info: "bg-sky-500/10 text-sky-600",
    muted: "bg-muted text-muted-foreground",
  };
  const fmt = (n: number) => money ? fmtCompactINR(n) : Math.round(n).toLocaleString("en-IN");
  return (
    <Card className="break-inside-avoid">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="text-xl font-bold mt-1 truncate">{fmt(d.curr)}</p>
            <div className="flex items-center gap-2 mt-1">
              <DeltaBadge d={d} invert={invert} />
              <span className="text-[11px] text-muted-foreground">vs {fmt(d.prev)}</span>
            </div>
          </div>
          <div className={`p-1.5 rounded-md shrink-0 ${tones[tone]}`}><Icon className="w-4 h-4" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------- Component ----------
function WeeklyDigest() {
  const { hasRole, loading: authLoading } = useAuth();
  const allowed = hasRole(["super_admin", "admin", "accounts"]);

  // Week windows
  const { weekStart, weekEnd, prevStart, prevEnd, generatedAt } = useMemo(() => {
    const now = new Date();
    const ws = startOfWeekMon(addDays(now, -7)); // last completed week starts last Monday
    const we = addDays(ws, 6);
    const pws = addDays(ws, -7);
    const pwe = addDays(ws, -1);
    return { weekStart: ws, weekEnd: we, prevStart: pws, prevEnd: pwe, generatedAt: now };
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ["weekly-digest", iso(weekStart)],
    enabled: allowed,
    queryFn: async () => {
      const ws = iso(weekStart), we = iso(weekEnd);
      const pws = iso(prevStart), pwe = iso(prevEnd);
      const today = iso(new Date());
      const horizonStr = iso(addDays(new Date(), 28));

      const [
        invCurr, invPrev, recCurr, recPrev, billCurr, billPrev, payCurr, payPrev,
        arOpen, apOpen,
        rabCurr, rabPrev, grnCurr, grnPrev, msCurr, msPrev, dsrCurr, dsrPrev,
        poCurr, poPrev, indPending, lowStock, varCount,
        empActive, leavesApproved, hseHigh, ncrOpen,
        cfAR, cfAP, cfRaPipe, cfPO, cfBanks, cfEmps, cfLastPayroll,
        excAR, excAP, excIndents, excEMD, excVar, excHSE, excNCR,
      ] = await Promise.all([
        // Finance KPIs
        supabase.from("gst_invoices").select("total").gte("invoice_date", ws).lte("invoice_date", we),
        supabase.from("gst_invoices").select("total").gte("invoice_date", pws).lte("invoice_date", pwe),
        supabase.from("invoice_receipts").select("amount").gte("payment_date", ws).lte("payment_date", we),
        supabase.from("invoice_receipts").select("amount").gte("payment_date", pws).lte("payment_date", pwe),
        supabase.from("vendor_invoices").select("total_amount").gte("invoice_date", ws).lte("invoice_date", we),
        supabase.from("vendor_invoices").select("total_amount").gte("invoice_date", pws).lte("invoice_date", pwe),
        supabase.from("bill_payments").select("amount").gte("payment_date", ws).lte("payment_date", we),
        supabase.from("bill_payments").select("amount").gte("payment_date", pws).lte("payment_date", pwe),
        supabase.from("gst_invoices").select("total,paid_amount").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,status"),
        // Project execution
        supabase.from("ra_bills").select("id").gte("bill_date", ws).lte("bill_date", we),
        supabase.from("ra_bills").select("id").gte("bill_date", pws).lte("bill_date", pwe),
        supabase.from("grns").select("id").gte("received_at", ws).lte("received_at", we + "T23:59:59"),
        supabase.from("grns").select("id").gte("received_at", pws).lte("received_at", pwe + "T23:59:59"),
        supabase.from("project_milestones").select("id").eq("status", "completed").gte("updated_at", ws).lte("updated_at", we + "T23:59:59"),
        supabase.from("project_milestones").select("id").eq("status", "completed").gte("updated_at", pws).lte("updated_at", pwe + "T23:59:59"),
        supabase.from("daily_site_reports").select("id").gte("report_date", ws).lte("report_date", we),
        supabase.from("daily_site_reports").select("id").gte("report_date", pws).lte("report_date", pwe),
        // Procurement
        supabase.from("purchase_orders").select("id").gte("po_date", ws).lte("po_date", we),
        supabase.from("purchase_orders").select("id").gte("po_date", pws).lte("po_date", pwe),
        supabase.from("purchase_indents").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("inventory_items").select("current_stock,min_stock").limit(2000),
        supabase.from("vendor_invoices").select("id", { count: "exact", head: true }).eq("match_status", "variance"),
        // People & Safety
        supabase.from("employees").select("id", { count: "exact", head: true }).eq("employment_status", "active"),
        supabase.from("leave_requests").select("id").eq("status", "approved").gte("start_date", ws).lte("start_date", we),
        supabase.from("hse_incidents").select("id,severity,status").not("status", "eq", "closed").in("severity", ["high", "critical"]),
        supabase.from("qa_ncrs").select("id").not("status", "eq", "closed"),
        // Cashflow snapshot (next 28 days)
        supabase.from("gst_invoices").select("total,paid_amount,due_date").gte("due_date", today).lte("due_date", horizonStr).neq("status", "paid").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,due_date,status").gte("due_date", today).lte("due_date", horizonStr).neq("status", "paid"),
        supabase.from("ra_bills").select("net_payable,gross_value,amount,bill_date").eq("status", "approved").is("invoice_id", null),
        supabase.from("purchase_orders").select("grand_total,total_amount,delivery_date,po_date").in("status", ["approved", "sent", "partial"]),
        supabase.from("bank_accounts").select("opening_balance").limit(50),
        supabase.from("employees").select("ctc_annual").eq("employment_status", "active"),
        supabase.from("payroll_runs").select("total_net").order("period_year", { ascending: false }).order("period_month", { ascending: false }).limit(1),
        // Top exceptions (current state)
        supabase.from("gst_invoices").select("id,invoice_no,total,paid_amount,due_date").lt("due_date", today).neq("status", "paid").neq("status", "cancelled").limit(20),
        supabase.from("vendor_invoices").select("id,invoice_no,total_amount,due_date").lt("due_date", today).neq("status", "paid").limit(20),
        supabase.from("purchase_indents").select("id,indent_no,created_at").eq("status", "pending").limit(10),
        supabase.from("tender_emd_bg").select("id,reference_no,validity_date,amount").lte("validity_date", iso(addDays(new Date(), 30))).gte("validity_date", today).limit(10),
        supabase.from("vendor_invoices").select("id,invoice_no,variance_amount").eq("match_status", "variance").limit(10),
        supabase.from("hse_incidents").select("id,severity,description").in("severity", ["high", "critical"]).not("status", "eq", "closed").limit(10),
        supabase.from("qa_ncrs").select("id,description").not("status", "eq", "closed").limit(10),
      ]);

      const sum = (rows: any[] | null | undefined, k: string) =>
        (rows || []).reduce((s, r) => s + Number(r[k] || 0), 0);
      const cnt = (rows: any[] | null | undefined) => (rows?.length || 0);

      const arOutCurr = (arOpen.data || []).reduce((s: number, r: any) => s + (Number(r.total || 0) - Number(r.paid_amount || 0)), 0);
      const apOutCurr = (apOpen.data || []).filter((r: any) => r.status !== "paid").reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0);
      // Approximate prev: AR/AP open snapshots are point-in-time; use last week's net delta as the change indicator
      const arOutPrev = arOutCurr - (sum(invCurr.data, "total") - sum(recCurr.data, "amount")) + (sum(invPrev.data, "total") - sum(recPrev.data, "amount"));
      const apOutPrev = apOutCurr - (sum(billCurr.data, "total_amount") - sum(payCurr.data, "amount")) + (sum(billPrev.data, "total_amount") - sum(payPrev.data, "amount"));

      // Low stock count
      const lowStockCount = (lowStock.data || []).filter((r: any) => Number(r.min_stock || 0) > 0 && Number(r.current_stock || 0) <= Number(r.min_stock)).length;

      // Cashflow next 4 weeks (Mon–Sun) buckets
      const buckets: { week: string; weekStart: string; inflow: number; outflow: number; net: number }[] = [];
      const tStart = startOfWeekMon(new Date());
      for (let i = 0; i < 4; i++) {
        const ws_ = addDays(tStart, i * 7);
        buckets.push({ week: `W${i + 1}`, weekStart: iso(ws_), inflow: 0, outflow: 0, net: 0 });
      }
      const bucketFor = (date: string) => {
        const d = startOfWeekMon(new Date(date));
        return buckets.find((b) => b.weekStart === iso(d)) || null;
      };
      (cfAR.data || []).forEach((r: any) => {
        const b = bucketFor(r.due_date); if (!b) return;
        b.inflow += Number(r.total || 0) - Number(r.paid_amount || 0);
      });
      (cfAP.data || []).forEach((r: any) => {
        const b = bucketFor(r.due_date); if (!b) return;
        b.outflow += Number(r.total_amount || 0);
      });
      (cfRaPipe.data || []).forEach((r: any) => {
        const base = r.bill_date ? new Date(r.bill_date) : new Date();
        const expected = iso(addDays(base, 30));
        const b = bucketFor(expected); if (!b) return;
        b.inflow += Number(r.net_payable ?? r.gross_value ?? r.amount ?? 0) * 0.8;
      });
      (cfPO.data || []).forEach((r: any) => {
        const date = r.delivery_date || (r.po_date ? iso(addDays(new Date(r.po_date), 21)) : null);
        if (!date) return;
        const b = bucketFor(date); if (!b) return;
        b.outflow += Number(r.grand_total ?? r.total_amount ?? 0) * 0.8;
      });
      // Payroll & overheads (simple monthly spread on the week containing the 28th)
      const lastRunNet = Number((cfLastPayroll.data?.[0] as any)?.total_net || 0);
      const ctcMonthly = (cfEmps.data || []).reduce((s: number, e: any) => s + Number(e.ctc_annual || 0), 0) / 12;
      const payrollMonthly = lastRunNet > 0 ? lastRunNet : ctcMonthly;
      const overheadsMonthly = Number(localStorage.getItem("cf.overheads") || 0);
      buckets.forEach((b) => {
        const start = new Date(b.weekStart);
        const end = addDays(start, 6);
        const has28 = start.getDate() <= 28 && end.getDate() >= 28 && start.getMonth() === end.getMonth();
        if (has28) b.outflow += payrollMonthly;
        if (start.getDate() <= 1 && end.getDate() >= 1) b.outflow += overheadsMonthly;
      });
      buckets.forEach((b) => { b.net = b.inflow - b.outflow; });

      const opening = (cfBanks.data || []).reduce((s: number, b: any) => s + Number(b.opening_balance || 0), 0);

      // Top exceptions list
      const today_ = new Date();
      const exc: { id: string; cat: string; sev: "high" | "medium" | "low"; title: string; detail: string; to: string; icon: any }[] = [];
      (excAR.data || []).forEach((r: any) => {
        const due = Number(r.total || 0) - Number(r.paid_amount || 0);
        if (due <= 0) return;
        const days = Math.floor((today_.getTime() - new Date(r.due_date).getTime()) / 86400000);
        exc.push({ id: `ar-${r.id}`, cat: "Receivables", sev: days > 60 ? "high" : days > 30 ? "medium" : "low",
          title: `Invoice ${r.invoice_no} overdue ${days}d`, detail: `${fmtINR(due)} pending`,
          to: "/finance/aging", icon: Wallet });
      });
      (excAP.data || []).forEach((r: any) => {
        const days = Math.floor((today_.getTime() - new Date(r.due_date).getTime()) / 86400000);
        exc.push({ id: `ap-${r.id}`, cat: "Payables", sev: days > 60 ? "high" : "medium",
          title: `Bill ${r.invoice_no} overdue ${days}d`, detail: `${fmtINR(Number(r.total_amount || 0))} payable`,
          to: "/finance/bills", icon: Wallet });
      });
      (excIndents.data || []).forEach((r: any) => {
        const days = Math.floor((today_.getTime() - new Date(r.created_at).getTime()) / 86400000);
        if (days >= 2) exc.push({ id: `ind-${r.id}`, cat: "Procurement", sev: days > 7 ? "high" : "medium",
          title: `Indent ${r.indent_no} pending ${days}d`, detail: "Awaiting approval",
          to: "/procurement/indents", icon: Clock });
      });
      (excEMD.data || []).forEach((r: any) => {
        const days = Math.ceil((new Date(r.validity_date).getTime() - today_.getTime()) / 86400000);
        exc.push({ id: `emd-${r.id}`, cat: "Tenders", sev: days <= 7 ? "high" : "medium",
          title: `EMD/BG ${r.reference_no || ""} expires in ${days}d`, detail: fmtINR(Number(r.amount || 0)),
          to: "/tenders/emd", icon: ShieldCheck });
      });
      (excVar.data || []).forEach((r: any) => {
        exc.push({ id: `var-${r.id}`, cat: "Procurement", sev: "medium",
          title: `3-way variance ${r.invoice_no}`, detail: `Variance ${fmtINR(Math.abs(Number(r.variance_amount || 0)))}`,
          to: "/procurement/variance-approvals", icon: AlertTriangle });
      });
      (excHSE.data || []).forEach((r: any) => {
        exc.push({ id: `hse-${r.id}`, cat: "HSE", sev: "high",
          title: `${String(r.severity).toUpperCase()} HSE incident`, detail: String(r.description || "").slice(0, 120),
          to: "/hse/incidents", icon: ShieldAlert });
      });
      (excNCR.data || []).forEach((r: any) => {
        exc.push({ id: `ncr-${r.id}`, cat: "Quality", sev: "medium",
          title: "Open NCR", detail: String(r.description || "").slice(0, 120),
          to: "/quality/ncrs", icon: AlertTriangle });
      });
      const order = { high: 0, medium: 1, low: 2 } as const;
      exc.sort((a, b) => order[a.sev] - order[b.sev]);
      const topExceptions = exc.slice(0, 10);

      return {
        // Finance
        revenue: { curr: sum(invCurr.data, "total"), prev: sum(invPrev.data, "total") } as Delta,
        collections: { curr: sum(recCurr.data, "amount"), prev: sum(recPrev.data, "amount") } as Delta,
        billsPosted: { curr: sum(billCurr.data, "total_amount"), prev: sum(billPrev.data, "total_amount") } as Delta,
        payments: { curr: sum(payCurr.data, "amount"), prev: sum(payPrev.data, "amount") } as Delta,
        arOut: { curr: arOutCurr, prev: arOutPrev } as Delta,
        apOut: { curr: apOutCurr, prev: apOutPrev } as Delta,
        // Project execution
        rab: { curr: cnt(rabCurr.data), prev: cnt(rabPrev.data) } as Delta,
        grn: { curr: cnt(grnCurr.data), prev: cnt(grnPrev.data) } as Delta,
        ms: { curr: cnt(msCurr.data), prev: cnt(msPrev.data) } as Delta,
        dsr: { curr: cnt(dsrCurr.data), prev: cnt(dsrPrev.data) } as Delta,
        // Procurement
        po: { curr: cnt(poCurr.data), prev: cnt(poPrev.data) } as Delta,
        indPending: indPending.count || 0,
        lowStock: lowStockCount,
        variance: varCount.count || 0,
        // People & Safety
        empActive: empActive.count || 0,
        leavesApproved: cnt(leavesApproved.data),
        hseHigh: cnt(hseHigh.data),
        ncrOpen: cnt(ncrOpen.data),
        // Cashflow snapshot
        cashflow: buckets,
        opening,
        payrollMonthly,
        // Exceptions
        topExceptions,
      };
    },
  });

  // ---------- CSV export ----------
  const exportCsv = () => {
    if (!data) return;
    const lines: string[] = [];
    const range = `${iso(weekStart)} to ${iso(weekEnd)}`;
    lines.push(`Weekly Digest,${range}`);
    lines.push("");
    lines.push("Section,Metric,Current,Previous,Change %");
    const rows: [string, string, number, number][] = [
      ["Finance", "Revenue invoiced", data.revenue.curr, data.revenue.prev],
      ["Finance", "Collections received", data.collections.curr, data.collections.prev],
      ["Finance", "AR outstanding", data.arOut.curr, data.arOut.prev],
      ["Finance", "Vendor bills posted", data.billsPosted.curr, data.billsPosted.prev],
      ["Finance", "Payments made", data.payments.curr, data.payments.prev],
      ["Finance", "AP outstanding", data.apOut.curr, data.apOut.prev],
      ["Project execution", "RA bills raised", data.rab.curr, data.rab.prev],
      ["Project execution", "GRNs received", data.grn.curr, data.grn.prev],
      ["Project execution", "Milestones completed", data.ms.curr, data.ms.prev],
      ["Project execution", "DSRs logged", data.dsr.curr, data.dsr.prev],
      ["Procurement", "POs raised", data.po.curr, data.po.prev],
    ];
    rows.forEach(([s, m, c, p]) => lines.push(`"${s}","${m}",${Math.round(c)},${Math.round(p)},${deltaPct({ curr: c, prev: p })}`));
    lines.push(`"Procurement","Indents pending",${data.indPending},,`);
    lines.push(`"Procurement","Low-stock items",${data.lowStock},,`);
    lines.push(`"Procurement","3-way variance count",${data.variance},,`);
    lines.push(`"People & Safety","Active employees",${data.empActive},,`);
    lines.push(`"People & Safety","Leaves approved (week)",${data.leavesApproved},,`);
    lines.push(`"People & Safety","High/critical HSE incidents",${data.hseHigh},,`);
    lines.push(`"People & Safety","Open NCRs",${data.ncrOpen},,`);
    lines.push("");
    lines.push("Cashflow next 4 weeks");
    lines.push("Week,WeekStart,Inflow,Outflow,Net");
    data.cashflow.forEach((b) => lines.push(`${b.week},${b.weekStart},${Math.round(b.inflow)},${Math.round(b.outflow)},${Math.round(b.net)}`));
    lines.push("");
    lines.push("Top exceptions");
    lines.push("Severity,Category,Title,Detail");
    data.topExceptions.forEach((e) => lines.push(`${e.sev},"${e.cat}","${e.title.replace(/"/g, '""')}","${e.detail.replace(/"/g, '""')}"`));

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `weekly-digest-${iso(weekStart)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  // ---------- Render guards ----------
  if (authLoading) return <div className="text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Checking access…</div>;
  if (!allowed) {
    return (
      <Card>
        <CardContent className="p-10 text-center">
          <Lock className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
          <div className="font-semibold">Restricted</div>
          <div className="text-sm text-muted-foreground mt-1">The weekly digest is visible to admins and the accounts team only.</div>
        </CardContent>
      </Card>
    );
  }
  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }

  const sevTone = (s: string) => s === "high" ? "destructive" : s === "medium" ? "default" : "secondary";

  return (
    <div className="space-y-5 print:space-y-3">
      {/* Header strip */}
      <Card className="print:shadow-none print:border-0">
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <div className="p-2 rounded-md bg-primary/10 text-primary"><CalendarRange className="h-5 w-5" /></div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">Weekly Digest · {fmtDate(weekStart)} → {fmtDate(weekEnd)}</div>
            <div className="text-xs text-muted-foreground">Generated {generatedAt.toLocaleString("en-IN")} · vs prior week {fmtDate(prevStart)} → {fmtDate(prevEnd)}</div>
          </div>
          <div className="ml-auto flex items-center gap-2 print:hidden">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-1" /> Print / PDF
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-4 w-4 mr-1" /> Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPI deltas */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Finance — week-over-week</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiTile label="Revenue invoiced" d={data.revenue} icon={TrendingUp} tone="success" />
          <KpiTile label="Collections" d={data.collections} icon={Receipt} tone="info" />
          <KpiTile label="AR outstanding" d={data.arOut} icon={Wallet} tone="warning" invert />
          <KpiTile label="Bills posted" d={data.billsPosted} icon={TrendingDown} tone="muted" />
          <KpiTile label="Payments made" d={data.payments} icon={Receipt} tone="muted" />
          <KpiTile label="AP outstanding" d={data.apOut} icon={Wallet} tone="warning" invert />
        </div>
      </section>

      {/* Project execution */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Project execution</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiTile label="RA bills raised" d={data.rab} icon={FileText} tone="info" money={false} />
          <KpiTile label="GRNs received" d={data.grn} icon={Boxes} tone="info" money={false} />
          <KpiTile label="Milestones done" d={data.ms} icon={HardHat} tone="success" money={false} />
          <KpiTile label="DSRs logged" d={data.dsr} icon={FileText} tone="default" money={false} />
        </div>
      </section>

      {/* Procurement & Inventory */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Procurement & Inventory</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiTile label="POs raised" d={data.po} icon={ShoppingCart} tone="info" money={false} />
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Indents pending</p><p className="text-xl font-bold mt-1">{data.indPending}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Low-stock items</p><p className={`text-xl font-bold mt-1 ${data.lowStock > 0 ? "text-amber-600" : ""}`}>{data.lowStock}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">3-way variance</p><p className={`text-xl font-bold mt-1 ${data.variance > 0 ? "text-amber-600" : ""}`}>{data.variance}</p></CardContent></Card>
        </div>
      </section>

      {/* People & Safety */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">People & Safety</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Active employees</p><p className="text-xl font-bold mt-1 flex items-center gap-2"><Users className="h-4 w-4 text-sky-600" /> {data.empActive}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Leaves approved (week)</p><p className="text-xl font-bold mt-1">{data.leavesApproved}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">High/critical HSE</p><p className={`text-xl font-bold mt-1 flex items-center gap-2 ${data.hseHigh > 0 ? "text-red-600" : "text-emerald-600"}`}><ShieldAlert className="h-4 w-4" /> {data.hseHigh}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Open NCRs</p><p className={`text-xl font-bold mt-1 ${data.ncrOpen > 0 ? "text-amber-600" : ""}`}>{data.ncrOpen}</p></CardContent></Card>
        </div>
      </section>

      {/* Cashflow snapshot */}
      <Card className="break-inside-avoid">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Cashflow next 4 weeks</CardTitle>
          <p className="text-xs text-muted-foreground">Includes invoiced AR/AP, 80% of pipeline, payroll est. {fmtCompactINR(data.payrollMonthly)}/mo · Opening bank {fmtCompactINR(data.opening)}</p>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cashflow} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => fmtCompactINR(Number(v))} tick={{ fontSize: 12 }} width={70} />
                <Tooltip
                  formatter={(v: any, n: any) => [fmtCompactINR(Number(v)), n]}
                  labelFormatter={(l, p: any) => `${l} · ${p?.[0]?.payload?.weekStart ?? ""}`}
                  contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Bar dataKey="inflow" name="Inflow" fill="hsl(142 70% 45%)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="outflow" name="Outflow" fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="net" name="Net" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Top exceptions */}
      <Card className="break-inside-avoid">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Top 10 exceptions</CardTitle>
          <p className="text-xs text-muted-foreground">Highest severity first across all modules</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.topExceptions.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-6">No exceptions — all clear.</div>
          )}
          {data.topExceptions.map((e) => (
            <Link key={e.id} to={e.to} className="flex items-center gap-3 p-3 rounded-md border hover:bg-accent transition-colors print:hover:bg-transparent">
              <div className="p-2 rounded-md bg-muted"><e.icon className="w-4 h-4" /></div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{e.title}</div>
                <div className="text-xs text-muted-foreground truncate">{e.cat} · {e.detail}</div>
              </div>
              <Badge variant={sevTone(e.sev) as any} className="capitalize">{e.sev}</Badge>
              <ChevronRight className="w-4 h-4 text-muted-foreground print:hidden" />
            </Link>
          ))}
        </CardContent>
      </Card>

      <p className="text-[11px] text-muted-foreground text-center print:mt-4">
        Weekly Digest · generated {generatedAt.toLocaleString("en-IN")}
      </p>
    </div>
  );
}
