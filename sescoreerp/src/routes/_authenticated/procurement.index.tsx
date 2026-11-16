import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Badge } from "@/components/ui/badge";
import { MisHeader, MisTabs, MisKpi, MisHealth, MisActions, MisPanel, type MisAction, type Rag } from "@/components/mis/mis-template";
import { fmtCompactINR as cr } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/procurement/")({ component: ProcurementHub });

type View = "exec" | "purchase" | "stores" | "finance";
const VIEWS = [
  { key: "exec", label: "Executive View" },
  { key: "purchase", label: "Purchase View" },
  { key: "stores", label: "Stores View" },
  { key: "finance", label: "Finance View" },
];
const TABS = [
  { key: "overview", label: "Overview" },
  { key: "indents", label: "Indents", to: "/procurement/indents" },
  { key: "rfqs", label: "RFQs & Comparative", to: "/procurement/rfqs" },
  { key: "po", label: "Purchase Orders", to: "/procurement/po" },
  { key: "grn", label: "GRNs", to: "/procurement/grn" },
  { key: "aging", label: "Payments & 3-Way", to: "/procurement/aging" },
  { key: "variance", label: "Variance", to: "/procurement/variance-approvals" },
  { key: "rc", label: "Rate Contracts", to: "/procurement/rate-contracts" },
  { key: "vendors", label: "Vendors", to: "/vendors" },
];
const safe = async (p: PromiseLike<{ data: unknown; count?: number | null }>) => { try { const r = await p; return { data: (r.data as any[]) ?? [], count: r.count ?? null }; } catch { return { data: [] as any[], count: null }; } };

function ProcurementHub() {
  const { roles } = useAuth();
  const [view, setView] = useState<View>("exec");
  useEffect(() => {
    // Default lens by role; the selector can override.
    if (roles.includes("store_keeper")) setView("stores");
    else if (roles.includes("accounts")) setView("finance");
    else if (roles.includes("purchase_manager")) setView("purchase");
  }, [roles]);

  const { data: d } = useQuery({
    queryKey: ["proc-mis"],
    queryFn: async () => {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const todayISO = now.toISOString().slice(0, 10);
      const since90 = new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
      const [indents, rfqs, pos, grns, vinv, storesInd, recent] = await Promise.all([
        safe(supabase.from("purchase_indents").select("id,status,created_at")),
        safe(supabase.from("rfqs").select("id,status")),
        safe(supabase.from("purchase_orders").select("id,po_no,status,grand_total,po_date,delivery_date,vendor_id,vendors(name)").order("po_date", { ascending: false })),
        safe(supabase.from("grns").select("id,status,received_at,created_at")),
        safe(supabase.from("vendor_invoices").select("id,status,match_status,total_amount,due_date")),
        safe(supabase.from("stores_indents").select("id,status")),
        safe(supabase.from("purchase_orders").select("id,po_no,po_date,status,grand_total,vendors(name)").order("created_at", { ascending: false }).limit(6)),
      ]);
      const n = (v: unknown) => Number(v || 0);
      const live = pos.data.filter((p) => !["cancelled", "closed", "rejected"].includes(String(p.status)));
      const draft = pos.data.filter((p) => p.status === "draft");
      const openPos = live.filter((p) => !["draft", "received", "completed"].includes(String(p.status)));
      const overdue = openPos.filter((p) => p.delivery_date && p.delivery_date < todayISO);
      const mtd = pos.data.filter((p) => p.po_date && p.po_date >= monthStart);
      const openIndents = indents.data.filter((i) => ["draft", "submitted", "pending", "rfq_floated"].includes(String(i.status ?? "draft")));
      const floated = indents.data.filter((i) => ["rfq_floated", "converted", "closed", "approved"].includes(String(i.status)));
      const staleIndents = openIndents.filter((i) => i.created_at && (now.getTime() - new Date(i.created_at).getTime()) / 86400000 > 7);
      const unpaid = vinv.data.filter((v) => v.status !== "paid" && v.status !== "cancelled");
      const unmatched = vinv.data.filter((v) => v.match_status && v.match_status !== "matched" && v.status !== "cancelled");
      const overdueInv = unpaid.filter((v) => v.due_date && v.due_date < todayISO);
      const grnPending = grns.data.filter((g) => g.status === "pending" || g.status === "draft");
      const grnMonth = grns.data.filter((g) => (g.received_at ?? g.created_at ?? "") >= monthStart);
      const vendorMap = new Map<string, { name: string; total: number; count: number }>();
      for (const p of pos.data.filter((p) => p.po_date && p.po_date >= since90 && p.vendor_id)) {
        const cur = vendorMap.get(p.vendor_id) ?? { name: p.vendors?.name ?? "—", total: 0, count: 0 };
        cur.total += n(p.grand_total); cur.count += 1; vendorMap.set(p.vendor_id, cur);
      }
      return {
        openIndents: openIndents.length, staleIndents: staleIndents.length,
        indentConv: indents.data.length ? Math.round((floated.length / indents.data.length) * 100) : 0,
        openRfqs: rfqs.data.filter((r) => r.status === "open").length,
        draftPos: draft.length, draftValue: draft.reduce((s, p) => s + n(p.grand_total), 0), draftList: draft.slice(0, 5),
        openPos: openPos.length, openPoValue: openPos.reduce((s, p) => s + n(p.grand_total), 0),
        overdue: overdue.length, overdueList: overdue.slice(0, 5),
        onTimePct: openPos.length ? Math.round(((openPos.length - overdue.length) / openPos.length) * 100) : 100,
        approvalPct: live.length ? Math.round(((live.length - draft.length) / live.length) * 100) : 100,
        mtdSpend: mtd.reduce((s, p) => s + n(p.grand_total), 0), mtdCount: mtd.length,
        grnPending: grnPending.length, grnMonth: grnMonth.length,
        storesOpen: storesInd.data.filter((s) => ["open", "pending", "submitted"].includes(String(s.status))).length,
        unpaid: unpaid.length, unpaidValue: unpaid.reduce((s, v) => s + n(v.total_amount), 0),
        unmatched: unmatched.length, matchPct: vinv.data.length ? Math.round(((vinv.data.length - unmatched.length) / vinv.data.length) * 100) : 100,
        overdueInv: overdueInv.length, overdueInvValue: overdueInv.reduce((s, v) => s + n(v.total_amount), 0),
        topVendors: [...vendorMap.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.total - a.total).slice(0, 5),
        recent: recent.data,
      };
    },
  });

  /* ---- RAG + rows ---- */
  const rag: Rag = !d ? "green" : d.overdue > 5 || d.draftPos > 10 || d.overdueInv > 5 ? "red" : d.overdue > 0 || d.draftPos > 5 || d.unmatched > 0 || d.staleIndents > 0 ? "amber" : "green";
  const ragNote = !d ? "loading" : rag === "green" ? "on track" : rag === "amber" ? "attention" : "action needed";
  const rows = d ? [
    { label: "Indent → RFQ conversion", value: `${d.indentConv}%`, pct: d.indentConv, rag: (d.indentConv >= 70 ? "green" : d.indentConv >= 40 ? "amber" : "red") as Rag },
    { label: "PO approval", value: `${d.approvalPct}% · ${d.draftPos} draft`, pct: d.approvalPct, rag: (d.draftPos > 10 ? "red" : d.draftPos > 5 ? "amber" : "green") as Rag },
    { label: "On-time deliveries", value: `${d.onTimePct}% · ${d.overdue} overdue`, pct: d.onTimePct, rag: (d.overdue > 5 ? "red" : d.overdue > 0 ? "amber" : "green") as Rag },
    { label: "3-way matched invoices", value: `${d.matchPct}% · ${d.unmatched} open`, pct: d.matchPct, rag: (d.unmatched > 5 ? "red" : d.unmatched > 0 ? "amber" : "green") as Rag },
  ] : [];

  /* ---- Actions (derived) ---- */
  const actions: MisAction[] = useMemo(() => {
    if (!d) return [];
    const a: MisAction[] = [];
    if (d.draftPos) a.push({ title: `Approve ${d.draftPos} draft PO${d.draftPos > 1 ? "s" : ""} worth ${cr(d.draftValue)}`, detail: "Oldest first — vendors cannot start until the PO is released.", tone: "red", to: "/procurement/po" });
    if (d.overdue) a.push({ title: `Chase ${d.overdue} overdue deliver${d.overdue > 1 ? "ies" : "y"}`, detail: "Call vendors, update delivery dates, flag site impact.", tone: "amber", to: "/procurement/po" });
    if (d.unmatched) a.push({ title: `Resolve ${d.unmatched} unmatched vendor invoice${d.unmatched > 1 ? "s" : ""}`, detail: "PO → GRN → Invoice 3-way match before payment.", tone: "blue", to: "/procurement/aging" });
    if (d.staleIndents) a.push({ title: `Float RFQs for ${d.staleIndents} indent${d.staleIndents > 1 ? "s" : ""} older than 7 days`, detail: "Site requirements waiting — convert to RFQ or reject.", tone: "amber", to: "/procurement/indents" });
    if (d.grnPending) a.push({ title: `Post ${d.grnPending} pending GRN${d.grnPending > 1 ? "s" : ""} to stock`, detail: "Received material is not in inventory until GRN is posted.", tone: "green", to: "/procurement/grn" });
    if (d.overdueInv) a.push({ title: `Release ${cr(d.overdueInvValue)} overdue vendor payments`, detail: `${d.overdueInv} invoice${d.overdueInv > 1 ? "s" : ""} past due date — protect vendor relationships.`, tone: "red", to: "/procurement/aging" });
    return a.slice(0, 5);
  }, [d]);

  /* ---- KPI set per lens ---- */
  const kpis = !d ? [] : view === "purchase" ? [
    { label: "Open indents", value: d.openIndents, sub: `${d.staleIndents} older than 7 days`, to: "/procurement/indents", tone: d.staleIndents ? "warn" as const : undefined },
    { label: "Open RFQs", value: d.openRfqs, sub: "Awaiting vendor quotes", to: "/procurement/rfqs" },
    { label: "Draft POs", value: d.draftPos, sub: `${cr(d.draftValue)} awaiting approval`, to: "/procurement/po", tone: d.draftPos ? "warn" as const : undefined },
    { label: "Open PO value", value: cr(d.openPoValue), sub: `${d.openPos} POs in progress`, to: "/procurement/po" },
  ] : view === "stores" ? [
    { label: "Awaiting GRN", value: d.grnPending, sub: "Received, not yet posted", to: "/procurement/grn", tone: d.grnPending ? "warn" as const : undefined },
    { label: "Overdue deliveries", value: d.overdue, sub: `${d.onTimePct}% on time`, to: "/procurement/po", tone: d.overdue ? "danger" as const : "ok" as const },
    { label: "GRNs this month", value: d.grnMonth, sub: "Posted to stock", to: "/procurement/grn" },
    { label: "Stores indents", value: d.storesOpen, sub: "Open site requests", to: "/inventory/stores-indents" },
  ] : view === "finance" ? [
    { label: "Spend MTD", value: cr(d.mtdSpend), sub: `${d.mtdCount} POs this month` },
    { label: "Vendor invoices unpaid", value: d.unpaid, sub: `${cr(d.unpaidValue)} outstanding`, to: "/procurement/aging" },
    { label: "Overdue payments", value: cr(d.overdueInvValue), sub: `${d.overdueInv} past due`, to: "/procurement/aging", tone: d.overdueInv ? "danger" as const : "ok" as const },
    { label: "Unmatched invoices", value: d.unmatched, sub: `${d.matchPct}% 3-way matched`, to: "/procurement/variance-approvals", tone: d.unmatched ? "warn" as const : "ok" as const },
  ] : [
    { label: "Spend MTD", value: cr(d.mtdSpend), sub: `${d.mtdCount} POs this month` },
    { label: "Open PO value", value: cr(d.openPoValue), sub: `${d.openPos} POs in progress`, to: "/procurement/po" },
    { label: "Pending approvals", value: d.draftPos, sub: `${cr(d.draftValue)} waiting`, to: "/procurement/po", tone: d.draftPos ? "warn" as const : undefined },
    { label: "Overdue deliveries", value: d.overdue, sub: `${d.onTimePct}% on time`, to: "/procurement/po", tone: d.overdue ? "danger" as const : "ok" as const },
  ];

  return (
    <div>
      <MisHeader
        title="Procurement — Executive MIS"
        baseline={d ? <>Baseline: {d.openIndents} open indents · {d.openRfqs} open RFQs · {d.openPos} POs in progress · Spend MTD {cr(d.mtdSpend)}</> : "Indents → RFQs → POs → GRNs → 3-way match"}
        view={view} views={VIEWS} onView={(v) => setView(v as View)}
      />
      <MisTabs tabs={TABS} active="overview" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        {kpis.length ? kpis.map((k) => <MisKpi key={k.label} {...k} />) : [0, 1, 2, 3].map((i) => <MisKpi key={i} label="Loading" value="—" />)}
      </div>

      <div className="grid lg:grid-cols-[1.35fr_1fr] gap-4 mb-4">
        <MisHealth title="Overall Procurement Health" rag={rag} ragNote={ragNote} rows={rows} />
        <MisActions actions={actions} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <MisPanel title="Pending approvals" link={{ to: "/procurement/po", label: "All →" }}>
          <List rows={d?.draftList ?? []} empty="No POs awaiting approval." render={(p) => (
            <Link to="/procurement/po/$poId" params={{ poId: p.id }} className="flex items-center justify-between py-2 -mx-2 px-2 rounded hover:bg-muted/30">
              <div><div className="font-mono text-xs font-medium">{p.po_no}</div><div className="text-[11px] text-muted-foreground">{p.vendors?.name ?? "—"} · {p.po_date ?? "—"}</div></div>
              <span className="text-xs font-semibold">{cr(p.grand_total)}</span>
            </Link>
          )} />
        </MisPanel>
        <MisPanel title="Overdue deliveries" link={{ to: "/procurement/po", label: "All →" }}>
          <List rows={d?.overdueList ?? []} empty="All deliveries on track." render={(p) => {
            const days = p.delivery_date ? Math.floor((Date.now() - new Date(p.delivery_date).getTime()) / 86400000) : 0;
            return (
              <Link to="/procurement/po/$poId" params={{ poId: p.id }} className="flex items-center justify-between py-2 -mx-2 px-2 rounded hover:bg-muted/30">
                <div><div className="font-mono text-xs font-medium">{p.po_no}</div><div className="text-[11px] text-muted-foreground">{p.vendors?.name ?? "—"} · due {p.delivery_date}</div></div>
                <Badge variant="outline" className="text-[10px] border-red-500/40 text-red-700">{days}d late</Badge>
              </Link>
            );
          }} />
        </MisPanel>
        <MisPanel title="Top vendors (90 days)" link={{ to: "/vendors", label: "All →" }}>
          <List rows={d?.topVendors ?? []} empty="No vendor spend yet." render={(v, i) => (
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-mono w-5 h-5 grid place-items-center rounded-full bg-[#1f5fd1]/10 text-[#1f5fd1] shrink-0">{i + 1}</span>
                <div className="min-w-0"><div className="text-xs font-medium truncate">{v.name}</div><div className="text-[11px] text-muted-foreground">{v.count} PO{v.count > 1 ? "s" : ""}</div></div>
              </div>
              <span className="text-xs font-semibold">{cr(v.total)}</span>
            </div>
          )} />
        </MisPanel>
      </div>

      <div className="mt-4">
        <MisPanel title="Recent purchase orders" link={{ to: "/procurement/po" }}>
          <List rows={d?.recent ?? []} empty="No purchase orders yet." render={(p) => (
            <Link to="/procurement/po/$poId" params={{ poId: p.id }} className="flex items-center justify-between py-2.5 -mx-2 px-2 rounded hover:bg-muted/30">
              <div><div className="font-mono text-sm font-medium">{p.po_no}</div><div className="text-xs text-muted-foreground">{p.vendors?.name ?? "—"} · {p.po_date ?? "—"}</div></div>
              <div className="flex items-center gap-3"><span className="text-sm font-semibold">{cr(p.grand_total)}</span><Badge variant="outline" className="capitalize">{p.status}</Badge></div>
            </Link>
          )} />
        </MisPanel>
      </div>
    </div>
  );
}

function List<T extends { id: string }>({ rows, empty, render }: { rows: T[]; empty: string; render: (r: T, i: number) => React.ReactNode }) {
  if (!rows.length) return <p className="text-xs text-muted-foreground py-6 text-center">{empty}</p>;
  return <div className="divide-y">{rows.map((r, i) => <div key={r.id}>{render(r, i)}</div>)}</div>;
}
