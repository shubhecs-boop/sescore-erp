import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Clock, Wallet, Boxes, ShieldCheck, FileText, ChevronRight, Download, Filter, BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/analytics/exceptions")({ component: ExceptionsFeed });

import { AnalyticsFilters, emptyFilters, type AnalyticsFilterValue } from "@/components/analytics-filters";
const ScanButton = () => {
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    const { data, error } = await supabase.rpc("run_finance_alerts_scan");
    setRunning(false);
    if (error) {
      toast.error("Scan failed", { description: error.message });
      return;
    }
    const r = (data as any) || {};
    const total = (r.ar || 0) + (r.ap || 0) + (r.hse || 0);
    toast.success(total > 0 ? `Sent ${total} alert${total === 1 ? "" : "s"}` : "All clear — no new alerts", {
      description: `AR ${r.ar ?? 0} · AP ${r.ap ?? 0} · HSE ${r.hse ?? 0}`,
    });
  };
  return (
    <Button size="sm" variant="outline" onClick={run} disabled={running} className="h-7">
      {running ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <BellRing className="h-3.5 w-3.5 mr-1" />}
      Scan & alert
    </Button>
  );
};

interface Exc {
  id: string;
  category: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  refDate?: string;        // ISO date used by the date-range filter
  projectId?: string | null;
  department?: string | null;
  to?: string;
  icon: any;
}

function fmtINR(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function ExceptionsFeed() {
  const [items, setItems] = useState<Exc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const list: Exc[] = [];

      const [overdueAR, overdueAP, lowStock, pendingIndents, expiringEMD, varianceApprovals, pendingLeaves] = await Promise.all([
        supabase.from("gst_invoices").select("id,invoice_no,total,paid_amount,due_date,client_id,project_id").lt("due_date", today).neq("status", "paid").neq("status", "cancelled").limit(50),
        supabase.from("vendor_invoices").select("id,invoice_no,total_amount,due_date,vendor_id,po_id,purchase_orders(project_id)").lt("due_date", today).neq("status", "paid").limit(50),
        supabase.from("inventory_items").select("id,name,item_code,current_stock,min_stock").limit(2000),
        supabase.from("purchase_indents").select("id,indent_no,created_at,status,project_id").eq("status", "pending").limit(20),
        supabase.from("tender_emd_bg").select("id,reference_no,validity_date,amount").lte("validity_date", in30).gte("validity_date", today).limit(20),
        supabase.from("vendor_invoices").select("id,invoice_no,variance_amount,po_id,purchase_orders(project_id)").eq("match_status", "variance").limit(20),
        supabase.from("leave_requests").select("id,employee_id,leave_type,start_date,employees(department)").eq("status", "pending").limit(20),
      ]);

      (overdueAR.data || []).forEach((r: any) => {
        const due = Number(r.total || 0) - Number(r.paid_amount || 0);
        if (due <= 0) return;
        const days = Math.floor((Date.now() - new Date(r.due_date).getTime()) / 86400000);
        list.push({
          id: `ar-${r.id}`, category: "Receivables", severity: days > 60 ? "high" : days > 30 ? "medium" : "low",
          title: `Invoice ${r.invoice_no} overdue ${days}d`, detail: `${fmtINR(due)} pending collection`,
          refDate: r.due_date, projectId: r.project_id ?? null,
          to: "/finance/aging", icon: Wallet,
        });
      });

      (overdueAP.data || []).forEach((r: any) => {
        const days = Math.floor((Date.now() - new Date(r.due_date).getTime()) / 86400000);
        list.push({
          id: `ap-${r.id}`, category: "Payables", severity: days > 60 ? "high" : "medium",
          title: `Bill ${r.invoice_no} overdue ${days}d`, detail: `${fmtINR(Number(r.total_amount || 0))} payable`,
          refDate: r.due_date, projectId: r.purchase_orders?.project_id ?? null,
          to: "/finance/bills", icon: Wallet,
        });
      });

      (lowStock.data || []).forEach((r: any) => {
        const reorder = Number(r.min_stock || 0);
        const qty = Number(r.current_stock || 0);
        if (reorder > 0 && qty <= reorder) {
          list.push({
            id: `stk-${r.id}`, category: "Inventory", severity: qty === 0 ? "high" : "medium",
            title: `Low stock: ${r.name}`, detail: `Qty ${qty} ≤ reorder ${reorder} (${r.item_code ?? ""})`,
            to: "/inventory/reorder", icon: Boxes,
          });
        }
      });

      (pendingIndents.data || []).forEach((r: any) => {
        const days = Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86400000);
        if (days >= 2) {
          list.push({
            id: `ind-${r.id}`, category: "Procurement", severity: days > 7 ? "high" : "medium",
            title: `Indent ${r.indent_no} awaiting approval ${days}d`, detail: "Action: review & approve",
            refDate: (r.created_at || "").slice(0, 10), projectId: r.project_id ?? null,
            to: "/procurement/indents", icon: Clock,
          });
        }
      });

      (expiringEMD.data || []).forEach((r: any) => {
        const days = Math.ceil((new Date(r.validity_date).getTime() - Date.now()) / 86400000);
        list.push({
          id: `emd-${r.id}`, category: "Tenders", severity: days <= 7 ? "high" : "medium",
          title: `EMD/BG ${r.reference_no || ""} expiring in ${days}d`, detail: `${fmtINR(Number(r.amount || 0))}`,
          refDate: r.validity_date,
          to: "/tenders/emd", icon: ShieldCheck,
        });
      });

      (varianceApprovals.data || []).forEach((r: any) => {
        list.push({
          id: `var-${r.id}`, category: "Procurement", severity: "medium",
          title: `3-way match variance: ${r.invoice_no}`, detail: `Variance ${fmtINR(Math.abs(Number(r.variance_amount || 0)))}`,
          projectId: r.purchase_orders?.project_id ?? null,
          to: "/procurement/variance-approvals", icon: AlertTriangle,
        });
      });

      (pendingLeaves.data || []).forEach((r: any) => {
        list.push({
          id: `lv-${r.id}`, category: "HR", severity: "low",
          title: `Pending leave request (${r.leave_type})`, detail: `From ${r.start_date}`,
          refDate: r.start_date, department: r.employees?.department ?? null,
          to: "/hrms/leave", icon: FileText,
        });
      });

      const order = { high: 0, medium: 1, low: 2 } as const;
      list.sort((a, b) => order[a.severity] - order[b.severity]);
      setItems(list);
      setLoading(false);
    })();
  }, []);

  const [sevFilter, setSevFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [drill, setDrill] = useState<AnalyticsFilterValue>(emptyFilters);

  const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category))).sort(), [items]);

  const filtered = useMemo(() => {
    const fromMs = drill.from ? new Date(drill.from.getFullYear(), drill.from.getMonth(), drill.from.getDate()).getTime() : null;
    const toMs = drill.to ? new Date(drill.to.getFullYear(), drill.to.getMonth(), drill.to.getDate(), 23, 59, 59).getTime() : null;
    return items.filter((i) => {
      if (sevFilter !== "all" && i.severity !== sevFilter) return false;
      if (catFilter !== "all" && i.category !== catFilter) return false;
      if (drill.projectId !== "all" && i.projectId !== drill.projectId) return false;
      if (drill.department !== "all" && i.department !== drill.department) return false;
      if (fromMs || toMs) {
        if (!i.refDate) return false;
        const t = new Date(i.refDate).getTime();
        if (fromMs && t < fromMs) return false;
        if (toMs && t > toMs) return false;
      }
      return true;
    });
  }, [items, sevFilter, catFilter, drill]);

  const grouped: Record<string, Exc[]> = {};
  filtered.forEach((it) => {
    grouped[it.category] = grouped[it.category] || [];
    grouped[it.category].push(it);
  });

  const sevTone = (s: string) => s === "high" ? "destructive" : s === "medium" ? "secondary" : "outline";

  const exportCsv = () => {
    const headers = ["Category", "Severity", "Title", "Detail"];
    const lines = [headers.join(",")];
    filtered.forEach((it) => {
      const row = [it.category, it.severity, it.title, it.detail].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
      lines.push(row);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `exceptions-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Exceptions</div><div className="text-2xl font-bold">{items.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-red-600">High</div><div className="text-2xl font-bold text-red-600">{items.filter(i => i.severity === "high").length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-amber-600">Medium</div><div className="text-2xl font-bold text-amber-600">{items.filter(i => i.severity === "medium").length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Low</div><div className="text-2xl font-bold">{items.filter(i => i.severity === "low").length}</div></CardContent></Card>
      </div>

      <AnalyticsFilters value={drill} onChange={setDrill} />

      <Card>
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs text-muted-foreground mr-1">Severity:</span>
          {(["all", "high", "medium", "low"] as const).map((s) => (
            <Button key={s} size="sm" variant={sevFilter === s ? "default" : "outline"} onClick={() => setSevFilter(s)} className="h-7 capitalize">{s}</Button>
          ))}
          <span className="text-xs text-muted-foreground ml-3 mr-1">Category:</span>
          <Button size="sm" variant={catFilter === "all" ? "default" : "outline"} onClick={() => setCatFilter("all")} className="h-7">All</Button>
          {categories.map((c) => (
            <Button key={c} size="sm" variant={catFilter === c ? "default" : "outline"} onClick={() => setCatFilter(c)} className="h-7">{c}</Button>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <ScanButton />
            <Button size="sm" variant="outline" onClick={exportCsv} disabled={!filtered.length} className="h-7">
              <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
      )}
      {!loading && filtered.length === 0 && <Card><CardContent className="p-8 text-center text-muted-foreground">{items.length === 0 ? "No exceptions found. All clear." : "No exceptions match the current filters."}</CardContent></Card>}

      {Object.entries(grouped).map(([cat, list]) => (
        <Card key={cat}>
          <CardHeader><CardTitle className="text-base">{cat} ({list.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {list.map((it) => (
              <Link key={it.id} to={it.to || "/dashboard"} className="flex items-center gap-3 p-3 rounded-md border hover:bg-accent transition-colors">
                <div className="p-2 rounded-md bg-muted"><it.icon className="w-4 h-4" /></div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{it.title}</div>
                  <div className="text-xs text-muted-foreground truncate">{it.detail}</div>
                </div>
                <Badge variant={sevTone(it.severity) as any}>{it.severity}</Badge>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

