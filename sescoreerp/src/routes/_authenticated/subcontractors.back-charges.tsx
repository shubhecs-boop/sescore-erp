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

export const Route = createFileRoute("/_authenticated/subcontractors/back-charges")({ component: AllBC });

const STATUSES = ["all", "pending", "applied", "waived"] as const;
const TYPES = ["all", "material", "damage", "labor", "delay", "rework", "other"] as const;

function AllBC() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("pending");
  const [type, setType] = useState<string>("all");
  const [subId, setSubId] = useState<string>("all");

  const { data: list = [], isLoading } = useQuery({
    queryKey: ["all-bc"],
    queryFn: async () => (await supabase.from("sc_back_charges").select("*,vendors:subcontractor_id(name),projects(name),work_orders(wo_no)").order("charge_date", { ascending: false })).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["bc-sub-filter"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").eq("is_subcontractor", true).order("name")).data ?? [],
  });

  const filtered = useMemo(() => (list as any[]).filter((b) => {
    if (status !== "all" && b.status !== status) return false;
    if (type !== "all" && b.type !== type) return false;
    if (subId !== "all" && b.subcontractor_id !== subId) return false;
    if (q && !`${b.charge_no} ${b.description ?? ""} ${b.vendors?.name ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [list, q, status, type, subId]);

  const totals = filtered.reduce((acc, b) => {
    acc.amount += Number(b.amount || 0);
    if (b.status === "pending") acc.pending += Number(b.amount || 0);
    if (b.status === "applied") acc.applied += Number(b.amount || 0);
    return acc;
  }, { amount: 0, pending: 0, applied: 0 });

  return (
    <div>
      <PageHeader title="Back-charges" subtitle="Cross-project subcontractor deductions" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <Stat label="Charges">{filtered.length}</Stat>
        <Stat label="Total">{fmtINR(totals.amount)}</Stat>
        <Stat label="Pending" highlight>{fmtINR(totals.pending)}</Stat>
        <Stat label="Applied">{fmtINR(totals.applied)}</Stat>
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search charge #, description, vendor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Sel value={status} onChange={setStatus} opts={STATUSES.map((s) => ({ value: s, label: s }))} />
        <Sel value={type} onChange={setType} opts={TYPES.map((t) => ({ value: t, label: t }))} />
        <Sel value={subId} onChange={setSubId} opts={[{ value: "all", label: "All subcontractors" }, ...(subs as any[]).map((s) => ({ value: s.id, label: s.name }))]} />
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs">
              <tr><th className="text-left p-2">Charge #</th><th className="text-left p-2">Date</th><th className="text-left p-2">Type</th><th className="text-left p-2">Subcontractor</th><th className="text-left p-2">Project / WO</th><th className="text-left p-2">Description</th><th className="text-right p-2">Amount</th><th className="text-left p-2">Status</th></tr>
            </thead>
            <tbody>
              {isLoading ? <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">Loading…</td></tr>
                : !filtered.length ? <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No charges match.</td></tr>
                : filtered.map((b) => (
                  <tr key={b.id} className="border-t hover:bg-accent/30">
                    <td className="p-2 font-mono">
                      <Link to="/projects/$projectId/back-charges" params={{ projectId: b.project_id }} className="hover:underline">{b.charge_no}</Link>
                    </td>
                    <td className="p-2 text-xs">{b.charge_date}</td>
                    <td className="p-2 capitalize text-xs">{b.type}</td>
                    <td className="p-2">{b.vendors?.name ?? "—"}</td>
                    <td className="p-2 text-xs">
                      <div>{b.projects?.name ?? "—"}</div>
                      {b.work_orders?.wo_no && <div className="font-mono text-muted-foreground">{b.work_orders.wo_no}</div>}
                    </td>
                    <td className="p-2 text-xs max-w-md truncate" title={b.description}>{b.description}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(b.amount)}</td>
                    <td className="p-2"><Badge variant={b.status === "applied" ? "default" : "outline"} className="capitalize">{b.status}</Badge></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
function Stat({ label, children, highlight }: { label: string; children: React.ReactNode; highlight?: boolean }) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className={`mt-1 text-lg font-semibold font-mono ${highlight ? "text-primary" : ""}`}>{children}</div></CardContent></Card>;
}
function Sel({ value, onChange, opts }: { value: string; onChange: (v: string) => void; opts: { value: string; label: string }[] }) {
  return <select className="h-9 rounded-md border bg-background px-2 text-sm capitalize" value={value} onChange={(e) => onChange(e.target.value)}>
    {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>;
}
