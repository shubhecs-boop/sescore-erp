import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ArrowLeft, Wallet, GitMerge, ScrollText, AlertTriangle,
  CheckCircle2, FileText, Search, Plus, Download, FileSpreadsheet,
} from "lucide-react";
import { format, differenceInDays } from "date-fns";
import { toast } from "sonner";
import { computeOverdueAlerts, TIER_META } from "@/lib/alerts/overdue";
import { exportToExcel, exportToPdf, fmtDate, todayStamp } from "@/lib/exporters/aging-export";

export const Route = createFileRoute("/_authenticated/procurement/aging")({
  component: withRoleGate("/procurement/aging", ProcurementAgingPage),
});

const inr = (n: number) => `₹${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

interface AgingRow {
  vendor_id: string;
  vendor_name: string;
  current: number;   // 0-30
  bucket31: number;  // 31-60
  bucket61: number;  // 61-90
  bucket90: number;  // 90+
  total: number;
  oldest_days: number;
}

function ProcurementAgingPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [grns, setGrns] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [showInvForm, setShowInvForm] = useState(false);
  const [invForm, setInvForm] = useState<any>({ status: "pending" });

  const [approvals, setApprovals] = useState<any[]>([]);

  async function loadAll() {
    const [v, p, g, i, pay, a, ap] = await Promise.all([
      supabase.from("vendors").select("id,name,gstin,category"),
      supabase.from("purchase_orders").select("id,po_no,vendor_id,po_date,grand_total,status"),
      supabase.from("grns").select("id,grn_no,po_id,received_at,status"),
      supabase.from("vendor_invoices").select("*").order("invoice_date", { ascending: false }),
      supabase.from("vendor_payments").select("*"),
      supabase.from("audit_log").select("*").in("table_name", ["vendor_invoices","vendor_payments","purchase_orders","grns"]).order("created_at", { ascending: false }).limit(100),
      supabase.from("approval_requests").select("id,entity_id,status,raised_at").eq("entity_type", "vendor_invoice_variance").order("raised_at", { ascending: false }),
    ]);
    setVendors(v.data ?? []); setPos(p.data ?? []); setGrns(g.data ?? []);
    setInvoices(i.data ?? []); setPayments(pay.data ?? []); setAudit(a.data ?? []);
    setApprovals(ap.data ?? []);
  }
  useEffect(() => { loadAll(); }, []);

  const vendorMap = useMemo(() => new Map(vendors.map(v => [v.id, v])), [vendors]);
  const poMap     = useMemo(() => new Map(pos.map(p => [p.id, p])), [pos]);
  const grnMap    = useMemo(() => new Map(grns.map(g => [g.id, g])), [grns]);
  // Latest approval request per invoice
  const approvalByInvoice = useMemo(() => {
    const m = new Map<string, any>();
    for (const a of approvals) if (!m.has(a.entity_id)) m.set(a.entity_id, a);
    return m;
  }, [approvals]);
  const pendingApprovals = useMemo(() => approvals.filter(a => a.status === "pending").length, [approvals]);

  // === AGING ===
  const aging: AgingRow[] = useMemo(() => {
    const map = new Map<string, AgingRow>();
    const today = new Date();
    const paidByInvoice = new Map<string, number>(); // not used; payments link to PO not invoice in current model
    const paidByPo = new Map<string, number>();
    for (const p of payments) {
      if (p.po_id) paidByPo.set(p.po_id, (paidByPo.get(p.po_id) ?? 0) + Number(p.amount || 0));
    }
    for (const inv of invoices) {
      if (inv.status === "paid") continue;
      const dueRef = inv.due_date ? new Date(inv.due_date) : new Date(inv.invoice_date);
      const days = differenceInDays(today, dueRef);
      const poTotal = Number(inv.total_amount || 0);
      const paid = inv.po_id ? Math.min(paidByPo.get(inv.po_id) ?? 0, poTotal) : 0;
      const outstanding = Math.max(poTotal - paid, 0);
      if (outstanding <= 0) continue;
      const v = vendorMap.get(inv.vendor_id);
      const row = map.get(inv.vendor_id) ?? {
        vendor_id: inv.vendor_id, vendor_name: v?.name ?? "—",
        current: 0, bucket31: 0, bucket61: 0, bucket90: 0, total: 0, oldest_days: 0,
      };
      if (days <= 30) row.current += outstanding;
      else if (days <= 60) row.bucket31 += outstanding;
      else if (days <= 90) row.bucket61 += outstanding;
      else row.bucket90 += outstanding;
      row.total += outstanding;
      row.oldest_days = Math.max(row.oldest_days, Math.max(days, 0));
      map.set(inv.vendor_id, row);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [invoices, payments, vendorMap]);

  const totals = useMemo(() => aging.reduce((acc, r) => ({
    current: acc.current + r.current, bucket31: acc.bucket31 + r.bucket31,
    bucket61: acc.bucket61 + r.bucket61, bucket90: acc.bucket90 + r.bucket90,
    total: acc.total + r.total,
  }), { current: 0, bucket31: 0, bucket61: 0, bucket90: 0, total: 0 }), [aging]);

  const alertCounts = useMemo(() => {
    const list = computeOverdueAlerts(invoices, payments, vendors);
    return {
      due_soon: list.filter((a) => a.tier === "due_soon").length,
      overdue:  list.filter((a) => a.tier === "overdue").length,
      critical: list.filter((a) => a.tier === "critical").length,
      total: list.length,
    };
  }, [invoices, payments, vendors]);

  // === 3-WAY MATCH ===
  type MatchRow = {
    invoice: any; po: any | null; grn: any | null;
    poTotal: number; invTotal: number; variance: number;
    status: "matched" | "variance" | "missing_po" | "missing_grn";
  };
  // Pre-bucket GRNs by PO id so we can detect indirect GRN coverage when the invoice
  // wasn't linked to a specific GRN at create time.
  const grnsByPo = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const g of grns) {
      if (!g.po_id) continue;
      const arr = m.get(g.po_id) ?? [];
      arr.push(g);
      m.set(g.po_id, arr);
    }
    return m;
  }, [grns]);
  const matches: MatchRow[] = useMemo(() => invoices.map(inv => {
    const po = inv.po_id ? poMap.get(inv.po_id) : null;
    const directGrn = inv.grn_id ? grnMap.get(inv.grn_id) : null;
    const poGrns = inv.po_id ? (grnsByPo.get(inv.po_id) ?? []) : [];
    const grn = directGrn ?? poGrns[0] ?? null;
    const hasGrn = !!directGrn || poGrns.length > 0;
    const poTotal = Number(po?.grand_total ?? 0);
    const invTotal = Number(inv.total_amount ?? 0);
    const variance = invTotal - poTotal;
    let status: MatchRow["status"] = "matched";
    if (!po) status = "missing_po";
    else if (!hasGrn) status = "missing_grn";
    else if (Math.abs(variance) > 1) status = "variance";
    return { invoice: inv, po, grn, poTotal, invTotal, variance, status };
  }), [invoices, poMap, grnMap, grnsByPo]);

  const matchStats = useMemo(() => ({
    matched:    matches.filter(m => m.status === "matched").length,
    variance:   matches.filter(m => m.status === "variance").length,
    missing_po: matches.filter(m => m.status === "missing_po").length,
    missing_grn:matches.filter(m => m.status === "missing_grn").length,
  }), [matches]);

  // === SAVE INVOICE ===
  async function saveInvoice() {
    if (!invForm.vendor_id || !invForm.invoice_no || !invForm.total_amount) {
      return toast.error("Vendor, invoice no, and total are required");
    }
    const { data: { user } } = await supabase.auth.getUser();
    const payload = {
      ...invForm,
      total_amount: Number(invForm.total_amount),
      basic_amount: Number(invForm.basic_amount || invForm.total_amount),
      gst_amount: Number(invForm.gst_amount || 0),
      created_by: user?.id,
    };
    const { error } = await supabase.from("vendor_invoices").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Invoice recorded");
    setShowInvForm(false); setInvForm({ status: "pending" });
    loadAll();
  }

  const filteredAging = aging.filter(r => r.vendor_name.toLowerCase().includes(search.toLowerCase()));
  const filteredMatches = matches.filter(m => {
    const v = vendorMap.get(m.invoice.vendor_id);
    const hay = `${m.invoice.invoice_no} ${v?.name ?? ""} ${m.po?.po_no ?? ""} ${m.grn?.grn_no ?? ""}`.toLowerCase();
    return hay.includes(search.toLowerCase());
  });
  const filteredAudit = audit.filter(a => {
    const hay = `${a.action ?? ""} ${a.table_name ?? ""} ${a.record_id ?? ""}`.toLowerCase();
    return hay.includes(search.toLowerCase());
  });

  // === EXPORT BUILDERS ===
  const filterMeta = search ? `search="${search}"` : "all rows";

  function buildAgingSheet() {
    const cols = ["Vendor", "0–30 d", "31–60 d", "61–90 d", "90+ d", "Total", "Oldest (days)"];
    const rows = filteredAging.map(r => [r.vendor_name, r.current, r.bucket31, r.bucket61, r.bucket90, r.total, r.oldest_days]);
    const totalsRow = ["TOTAL", totals.current, totals.bucket31, totals.bucket61, totals.bucket90, totals.total, ""];
    return { name: "Aging", columns: cols, rows, totalsRow };
  }
  function buildMatchSheet() {
    const cols = ["Invoice", "Date", "Vendor", "PO", "GRN", "PO Total", "Invoice Total", "Variance", "Status"];
    const rows = filteredMatches.map(m => {
      const v = vendorMap.get(m.invoice.vendor_id);
      return [
        m.invoice.invoice_no, fmtDate(m.invoice.invoice_date), v?.name ?? "—",
        m.po?.po_no ?? "", m.grn?.grn_no ?? "",
        m.po ? m.poTotal : "", m.invTotal, m.po ? m.variance : "",
        m.status.replace("_", " "),
      ];
    });
    return { name: "3-Way Match", columns: cols, rows };
  }
  function buildAuditSheet() {
    const cols = ["When", "Action", "Table", "Record", "Details"];
    const rows = filteredAudit.map(a => [
      format(new Date(a.created_at), "dd MMM yyyy HH:mm"),
      a.action, a.table_name, a.record_id ?? "",
      JSON.stringify(a.details ?? {}).slice(0, 500),
    ]);
    return { name: "Audit Trail", columns: cols, rows };
  }

  function exportAllExcel() {
    exportToExcel(`SES-Procurement-${todayStamp()}.xlsx`, [buildAgingSheet(), buildMatchSheet(), buildAuditSheet()]);
    toast.success("Workbook downloaded");
  }
  function exportAgingExcel() { exportToExcel(`SES-Aging-${todayStamp()}.xlsx`, [buildAgingSheet()]); toast.success("Aging exported"); }
  function exportMatchExcel() { exportToExcel(`SES-3WayMatch-${todayStamp()}.xlsx`, [buildMatchSheet()]); toast.success("3-Way Match exported"); }
  function exportAuditExcel() { exportToExcel(`SES-AuditTrail-${todayStamp()}.xlsx`, [buildAuditSheet()]); toast.success("Audit Trail exported"); }
  function exportAgingPdf() {
    const s = buildAgingSheet();
    exportToPdf(`SES-Aging-${todayStamp()}.pdf`, "Vendor Aging Report", s.columns, [...s.rows, s.totalsRow!], { filter: filterMeta });
    toast.success("Aging PDF downloaded");
  }
  function exportMatchPdf() {
    const s = buildMatchSheet();
    exportToPdf(`SES-3WayMatch-${todayStamp()}.pdf`, "3-Way Match Report", s.columns, s.rows, { filter: filterMeta });
    toast.success("3-Way Match PDF downloaded");
  }
  function exportAuditPdf() {
    const s = buildAuditSheet();
    exportToPdf(`SES-AuditTrail-${todayStamp()}.pdf`, "Procurement Audit Trail", s.columns, s.rows, { filter: filterMeta });
    toast.success("Audit PDF downloaded");
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/procurement"><ArrowLeft className="h-4 w-4 mr-1" />Back to Procurement</Link>
      </Button>

      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Wallet className="h-6 w-6 text-primary" />Vendor Payments & 3-Way Match
          </h1>
          <p className="text-sm text-muted-foreground">Aging buckets, GRN-to-invoice reconciliation, and full audit trail.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={exportAllExcel}>
            <FileSpreadsheet className="h-4 w-4 mr-1" />Export all (Excel)
          </Button>
          <Button size="sm" onClick={() => setShowInvForm(true)}><Plus className="h-4 w-4 mr-1" />Record Vendor Invoice</Button>
        </div>
      </div>

      {/* Alert tiers */}
      <Card className="p-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Payment alerts
          </div>
          <div className="flex gap-2 flex-wrap">
            <Badge className={TIER_META.due_soon.badge}>Due soon · {alertCounts.due_soon}</Badge>
            <Badge className={TIER_META.overdue.badge}>Overdue · {alertCounts.overdue}</Badge>
            <Badge className={TIER_META.critical.badge}>Critical · {alertCounts.critical}</Badge>
          </div>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-3"><div className="text-xs text-muted-foreground">Total Outstanding</div><div className="text-xl font-semibold tabular-nums">{inr(totals.total)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">0–30 days</div><div className="text-xl font-semibold tabular-nums text-emerald-600">{inr(totals.current)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">31–60 days</div><div className="text-xl font-semibold tabular-nums text-amber-600">{inr(totals.bucket31)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">61–90 days</div><div className="text-xl font-semibold tabular-nums text-orange-600">{inr(totals.bucket61)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">90+ days</div><div className="text-xl font-semibold tabular-nums text-rose-600">{inr(totals.bucket90)}</div></Card>
      </div>

      <Card className="p-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="text-xs text-muted-foreground">Variance approvals · accounts queue</div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{pendingApprovals} pending</Badge>
          <Button size="sm" variant="outline" asChild>
            <Link to="/procurement/variance-approvals">Open queue</Link>
          </Button>
        </div>
      </Card>

      {showInvForm && (
        <Card className="p-4 space-y-2 border-primary/30">
          <div className="grid sm:grid-cols-3 gap-2">
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={invForm.vendor_id ?? ""} onChange={e => setInvForm({ ...invForm, vendor_id: e.target.value })}>
              <option value="">Select vendor…</option>
              {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={invForm.po_id ?? ""} onChange={e => {
              const po = poMap.get(e.target.value);
              setInvForm({ ...invForm, po_id: e.target.value || null, vendor_id: po?.vendor_id ?? invForm.vendor_id });
            }}>
              <option value="">Link PO (optional)…</option>
              {pos.filter(p => !invForm.vendor_id || p.vendor_id === invForm.vendor_id).map(p => (
                <option key={p.id} value={p.id}>{p.po_no} · {inr(Number(p.grand_total))}</option>
              ))}
            </select>
            <select className="h-9 rounded-md border bg-background px-2 text-sm" value={invForm.grn_id ?? ""} onChange={e => setInvForm({ ...invForm, grn_id: e.target.value || null })}>
              <option value="">Link GRN (optional)…</option>
              {grns.filter(g => !invForm.po_id || g.po_id === invForm.po_id).map(g => <option key={g.id} value={g.id}>{g.grn_no}</option>)}
            </select>
            <Input placeholder="Invoice no" value={invForm.invoice_no ?? ""} onChange={e => setInvForm({ ...invForm, invoice_no: e.target.value })} />
            <Input type="date" value={invForm.invoice_date ?? ""} onChange={e => setInvForm({ ...invForm, invoice_date: e.target.value })} />
            <Input type="date" placeholder="Due date" value={invForm.due_date ?? ""} onChange={e => setInvForm({ ...invForm, due_date: e.target.value })} />
            <Input type="number" placeholder="Basic amount" value={invForm.basic_amount ?? ""} onChange={e => setInvForm({ ...invForm, basic_amount: e.target.value })} />
            <Input type="number" placeholder="GST amount" value={invForm.gst_amount ?? ""} onChange={e => setInvForm({ ...invForm, gst_amount: e.target.value })} />
            <Input type="number" placeholder="Total amount *" value={invForm.total_amount ?? ""} onChange={e => setInvForm({ ...invForm, total_amount: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowInvForm(false)}>Cancel</Button>
            <Button size="sm" onClick={saveInvoice}>Save Invoice</Button>
          </div>
        </Card>
      )}

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search vendor, invoice, PO, GRN…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="aging">
        <TabsList>
          <TabsTrigger value="aging"><Wallet className="h-4 w-4 mr-1" />Aging ({aging.length})</TabsTrigger>
          <TabsTrigger value="match"><GitMerge className="h-4 w-4 mr-1" />3-Way Match ({matches.length})</TabsTrigger>
          <TabsTrigger value="audit"><ScrollText className="h-4 w-4 mr-1" />Audit Trail ({audit.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="aging">
          <div className="flex justify-end gap-2 mb-2">
            <Button size="sm" variant="outline" disabled={filteredAging.length === 0} onClick={exportAgingExcel}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />Excel
            </Button>
            <Button size="sm" variant="outline" disabled={filteredAging.length === 0} onClick={exportAgingPdf}>
              <Download className="h-4 w-4 mr-1" />PDF
            </Button>
          </div>
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left p-3">Vendor</th>
                  <th className="text-right p-3">0–30 d</th>
                  <th className="text-right p-3">31–60 d</th>
                  <th className="text-right p-3">61–90 d</th>
                  <th className="text-right p-3">90+ d</th>
                  <th className="text-right p-3">Total</th>
                  <th className="text-right p-3">Oldest</th>
                </tr>
              </thead>
              <tbody>
                {filteredAging.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No outstanding vendor invoices.</td></tr>}
                {filteredAging.map(r => (
                  <tr key={r.vendor_id} className="border-t">
                    <td className="p-3 font-medium">{r.vendor_name}</td>
                    <td className="p-3 text-right tabular-nums">{r.current ? inr(r.current) : "—"}</td>
                    <td className="p-3 text-right tabular-nums text-amber-700">{r.bucket31 ? inr(r.bucket31) : "—"}</td>
                    <td className="p-3 text-right tabular-nums text-orange-700">{r.bucket61 ? inr(r.bucket61) : "—"}</td>
                    <td className="p-3 text-right tabular-nums text-rose-700 font-semibold">{r.bucket90 ? inr(r.bucket90) : "—"}</td>
                    <td className="p-3 text-right tabular-nums font-semibold">{inr(r.total)}</td>
                    <td className="p-3 text-right tabular-nums">
                      {r.oldest_days > 0 ? <Badge variant={r.oldest_days > 90 ? "destructive" : "outline"}>{r.oldest_days}d</Badge> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="match">
          <div className="flex justify-end gap-2 mb-2">
            <Button size="sm" variant="outline" disabled={filteredMatches.length === 0} onClick={exportMatchExcel}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />Excel
            </Button>
            <Button size="sm" variant="outline" disabled={filteredMatches.length === 0} onClick={exportMatchPdf}>
              <Download className="h-4 w-4 mr-1" />PDF
            </Button>
          </div>
          <div className="grid sm:grid-cols-4 gap-2 mb-3">
            <Card className="p-3 flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-600" /><div><div className="text-xs text-muted-foreground">Matched</div><div className="font-semibold">{matchStats.matched}</div></div></Card>
            <Card className="p-3 flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-600" /><div><div className="text-xs text-muted-foreground">Variance</div><div className="font-semibold">{matchStats.variance}</div></div></Card>
            <Card className="p-3 flex items-center gap-2"><FileText className="h-5 w-5 text-rose-600" /><div><div className="text-xs text-muted-foreground">Missing PO</div><div className="font-semibold">{matchStats.missing_po}</div></div></Card>
            <Card className="p-3 flex items-center gap-2"><FileText className="h-5 w-5 text-orange-600" /><div><div className="text-xs text-muted-foreground">Missing GRN</div><div className="font-semibold">{matchStats.missing_grn}</div></div></Card>
          </div>
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left p-3">Invoice</th><th className="text-left p-3">Vendor</th>
                  <th className="text-left p-3">PO</th><th className="text-left p-3">GRN</th>
                  <th className="text-right p-3">PO Total</th><th className="text-right p-3">Invoice Total</th>
                  <th className="text-right p-3">Variance</th><th className="text-left p-3">Status</th>
                  <th className="text-left p-3">Approval</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatches.length === 0 && <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">No invoices recorded yet.</td></tr>}
                {filteredMatches.map(m => {
                  const v = vendorMap.get(m.invoice.vendor_id);
                  return (
                    <tr key={m.invoice.id} className="border-t">
                      <td className="p-3">
                        <Link to="/procurement/invoice/$invoiceId" params={{ invoiceId: m.invoice.id }} className="font-medium text-primary hover:underline">
                          {m.invoice.invoice_no}
                        </Link>
                        <div className="text-xs text-muted-foreground">{format(new Date(m.invoice.invoice_date), "dd MMM yyyy")}</div>
                      </td>
                      <td className="p-3">{v?.name ?? "—"}</td>
                      <td className="p-3">{m.po?.po_no ?? <Badge variant="destructive" className="text-[10px]">none</Badge>}</td>
                      <td className="p-3">{m.grn?.grn_no ?? <Badge variant="outline" className="text-[10px]">none</Badge>}</td>
                      <td className="p-3 text-right tabular-nums">{m.po ? inr(m.poTotal) : "—"}</td>
                      <td className="p-3 text-right tabular-nums">{inr(m.invTotal)}</td>
                      <td className={`p-3 text-right tabular-nums ${Math.abs(m.variance) > 1 ? "text-rose-600 font-semibold" : "text-muted-foreground"}`}>
                        {m.po ? `${m.variance >= 0 ? "+" : ""}${inr(m.variance)}` : "—"}
                      </td>
                      <td className="p-3">
                        {m.status === "matched"     && <Badge className="bg-emerald-600 hover:bg-emerald-600">Matched</Badge>}
                        {m.status === "variance"    && <Badge className="bg-amber-500 hover:bg-amber-500">Variance</Badge>}
                        {m.status === "missing_po"  && <Badge variant="destructive">Missing PO</Badge>}
                        {m.status === "missing_grn" && <Badge className="bg-orange-500 hover:bg-orange-500">Missing GRN</Badge>}
                      </td>
                      <td className="p-3">
                        {(() => {
                          const ap = approvalByInvoice.get(m.invoice.id);
                          if (!ap) return <span className="text-xs text-muted-foreground">—</span>;
                          const cls =
                            ap.status === "approved" ? "bg-emerald-600 text-white"
                            : ap.status === "rejected" ? "bg-destructive text-destructive-foreground"
                            : ap.status === "changes_requested" ? "bg-orange-500 text-white"
                            : "bg-amber-500 text-white";
                          const lbl =
                            ap.status === "changes_requested" ? "Changes" :
                            ap.status === "pending" ? "Pending" :
                            ap.status.charAt(0).toUpperCase() + ap.status.slice(1);
                          return <Badge className={cls}>{lbl}</Badge>;
                        })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <div className="flex justify-end gap-2 mb-2">
            <Button size="sm" variant="outline" disabled={filteredAudit.length === 0} onClick={exportAuditExcel}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />Excel
            </Button>
            <Button size="sm" variant="outline" disabled={filteredAudit.length === 0} onClick={exportAuditPdf}>
              <Download className="h-4 w-4 mr-1" />PDF
            </Button>
          </div>
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left p-3">When</th><th className="text-left p-3">Action</th>
                  <th className="text-left p-3">Table</th><th className="text-left p-3">Record</th>
                  <th className="text-left p-3">Changes</th>
                </tr>
              </thead>
              <tbody>
                {audit.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No audit events yet.</td></tr>}
                {audit.map(a => {
                  const oldR = a.details?.old, newR = a.details?.new;
                  const changes: string[] = [];
                  if (a.action === "UPDATE" && oldR && newR) {
                    for (const k of Object.keys(newR)) {
                      if (k === "updated_at") continue;
                      if (JSON.stringify(oldR[k]) !== JSON.stringify(newR[k])) {
                        changes.push(`${k}: ${JSON.stringify(oldR[k])} → ${JSON.stringify(newR[k])}`);
                      }
                    }
                  }
                  return (
                    <tr key={a.id} className="border-t align-top">
                      <td className="p-3 whitespace-nowrap text-xs text-muted-foreground">{format(new Date(a.created_at), "dd MMM, HH:mm")}</td>
                      <td className="p-3"><Badge variant={a.action === "DELETE" ? "destructive" : a.action === "INSERT" ? "default" : "outline"} className="text-[10px]">{a.action}</Badge></td>
                      <td className="p-3 text-xs">{a.table_name}</td>
                      <td className="p-3 text-xs font-mono">{(a.record_id ?? "").slice(0, 8)}</td>
                      <td className="p-3 text-xs">
                        {a.action === "INSERT" && <span className="text-emerald-700">created</span>}
                        {a.action === "DELETE" && <span className="text-rose-700">deleted</span>}
                        {a.action === "UPDATE" && (
                          changes.length === 0 ? <span className="text-muted-foreground">no field changes</span>
                            : <ul className="space-y-0.5">{changes.slice(0, 4).map((c, i) => <li key={i} className="font-mono">{c}</li>)}{changes.length > 4 && <li className="text-muted-foreground">+{changes.length - 4} more</li>}</ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
