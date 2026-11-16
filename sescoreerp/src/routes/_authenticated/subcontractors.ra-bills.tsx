import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/subcontractors/ra-bills")({ component: AllRA });

const STATUSES = ["all", "submitted", "certified", "paid", "rejected"] as const;

function AllRA() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [subId, setSubId] = useState<string>("all");
  const [projId, setProjId] = useState<string>("all");

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["all-ra-bills"],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("*,vendors:subcontractor_id(name),projects(name),work_orders(wo_no)").order("bill_date", { ascending: false })).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["ra-sub-filter"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").eq("is_subcontractor", true).order("name")).data ?? [],
  });
  const { data: projs = [] } = useQuery({
    queryKey: ["ra-proj-filter"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const filtered = useMemo(() => (bills as any[]).filter((b) => {
    if (status !== "all" && b.status !== status) return false;
    if (subId !== "all" && b.subcontractor_id !== subId) return false;
    if (projId !== "all" && b.project_id !== projId) return false;
    if (q && !`${b.bill_no} ${b.work_orders?.wo_no ?? ""} ${b.vendors?.name ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [bills, q, status, subId, projId]);

  const totals = filtered.reduce((acc, b) => ({
    certified: acc.certified + Number(b.this_certified || 0),
    retention: acc.retention + Number(b.retention_amount || 0),
    netPay: acc.netPay + Number(b.net_payable || 0),
    paid: acc.paid + Number(b.amount_paid || 0),
  }), { certified: 0, retention: 0, netPay: 0, paid: 0 });

  return (
    <div>
      <PageHeader title="All RA bills" subtitle="Cross-project subcontractor running-account certificates" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <Stat label="Bills">{filtered.length}</Stat>
        <Stat label="Certified">{fmtINR(totals.certified)}</Stat>
        <Stat label="Net payable">{fmtINR(totals.netPay)}</Stat>
        <Stat label="Outstanding">{fmtINR(totals.netPay - totals.paid)}</Stat>
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search bill #, WO, vendor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Sel value={status} onChange={setStatus} opts={STATUSES.map((s) => ({ value: s, label: s }))} />
        <Sel value={subId} onChange={setSubId} opts={[{ value: "all", label: "All subcontractors" }, ...(subs as any[]).map((s) => ({ value: s.id, label: s.name }))]} />
        <Sel value={projId} onChange={setProjId} opts={[{ value: "all", label: "All projects" }, ...(projs as any[]).map((p) => ({ value: p.id, label: p.name }))]} />
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs">
              <tr>
                <th className="text-left p-2">Bill #</th>
                <th className="text-left p-2">Date</th>
                <th className="text-left p-2">WO</th>
                <th className="text-left p-2">Project</th>
                <th className="text-left p-2">Subcontractor</th>
                <th className="text-right p-2">Certified</th>
                <th className="text-right p-2">Retention</th>
                <th className="text-right p-2">Net pay</th>
                <th className="text-left p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? <tr><td colSpan={9} className="p-4 text-center text-muted-foreground">Loading…</td></tr>
                : !filtered.length ? <tr><td colSpan={9} className="p-4 text-center text-muted-foreground">No bills match.</td></tr>
                : filtered.map((b) => (
                  <tr key={b.id} className="border-t hover:bg-accent/30">
                    <td className="p-2 font-mono">
                      <Link to="/projects/$projectId/sc-bills" params={{ projectId: b.project_id }} className="underline-offset-2 hover:underline">{b.bill_no}</Link>
                    </td>
                    <td className="p-2 text-xs">{b.bill_date}</td>
                    <td className="p-2 font-mono text-xs">
                      {b.wo_id ? <Link to="/work-orders/$woId" params={{ woId: b.wo_id }} className="hover:underline">{b.work_orders?.wo_no}</Link> : "—"}
                    </td>
                    <td className="p-2 text-xs">{b.projects?.name ?? "—"}</td>
                    <td className="p-2">{b.vendors?.name ?? "—"}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(b.this_certified)}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(b.retention_amount)}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(b.net_payable)}</td>
                    <td className="p-2"><Badge variant={b.status === "paid" ? "default" : "outline"} className="capitalize">{b.status}</Badge></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold font-mono">{children}</div></CardContent></Card>;
}
function Sel({ value, onChange, opts }: { value: string; onChange: (v: string) => void; opts: { value: string; label: string }[] }) {
  return <select className="h-9 rounded-md border bg-background px-2 text-sm capitalize" value={value} onChange={(e) => onChange(e.target.value)}>
    {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>;
}
