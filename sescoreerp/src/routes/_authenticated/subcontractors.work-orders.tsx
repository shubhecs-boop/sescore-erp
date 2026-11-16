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

export const Route = createFileRoute("/_authenticated/subcontractors/work-orders")({ component: AllWOs });

const STATUSES = ["all", "draft", "issued", "in_progress", "completed", "closed"] as const;

function AllWOs() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [subId, setSubId] = useState<string>("all");
  const [projId, setProjId] = useState<string>("all");

  const { data: wos = [], isLoading } = useQuery({
    queryKey: ["all-wos"],
    queryFn: async () => (await supabase.from("work_orders").select("*,vendors:subcontractor_id(name),projects(name)").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["wo-sub-filter"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").eq("is_subcontractor", true).order("name")).data ?? [],
  });
  const { data: projs = [] } = useQuery({
    queryKey: ["wo-proj-filter"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const filtered = useMemo(() => (wos as any[]).filter((w) => {
    if (status !== "all" && w.status !== status) return false;
    if (subId !== "all" && w.subcontractor_id !== subId) return false;
    if (projId !== "all" && w.project_id !== projId) return false;
    if (q && !`${w.wo_no} ${w.scope ?? ""} ${w.vendors?.name ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  }), [wos, q, status, subId, projId]);

  const totalValue = filtered.reduce((s, w) => s + Number(w.value || 0), 0);
  const active = filtered.filter((w) => !["completed", "closed"].includes(w.status)).length;

  return (
    <div>
      <PageHeader title="All work orders" subtitle="Cross-project subcontractor work orders" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <Stat label="Total WOs">{filtered.length}</Stat>
        <Stat label="Active">{active}</Stat>
        <Stat label="Awarded value">{fmtINR(totalValue)}</Stat>
        <Stat label="Subcontractors">{new Set(filtered.map((w) => w.subcontractor_id).filter(Boolean)).size}</Stat>
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search WO #, scope, vendor…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={status} onChange={setStatus} options={STATUSES.map((s) => ({ value: s, label: s.replace("_", " ") }))} />
        <Select value={subId} onChange={setSubId} options={[{ value: "all", label: "All subcontractors" }, ...(subs as any[]).map((s) => ({ value: s.id, label: s.name }))]} />
        <Select value={projId} onChange={setProjId} options={[{ value: "all", label: "All projects" }, ...(projs as any[]).map((p) => ({ value: p.id, label: p.name }))]} />
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs">
              <tr><th className="text-left p-2">WO #</th><th className="text-left p-2">Project</th><th className="text-left p-2">Subcontractor</th><th className="text-left p-2">Status</th><th className="text-right p-2">Value</th><th className="text-right p-2">Retention %</th><th className="text-right p-2">Advance</th></tr>
            </thead>
            <tbody>
              {isLoading ? <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Loading…</td></tr>
                : !filtered.length ? <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No work orders match.</td></tr>
                : filtered.map((w) => (
                  <tr key={w.id} className="border-t hover:bg-accent/30">
                    <td className="p-2 font-mono"><Link to="/work-orders/$woId" params={{ woId: w.id }} className="underline-offset-2 hover:underline">{w.wo_no}</Link></td>
                    <td className="p-2"><Link to="/projects/$projectId" params={{ projectId: w.project_id }} className="text-xs hover:underline">{w.projects?.name ?? "—"}</Link></td>
                    <td className="p-2">{w.vendors?.name ?? <span className="text-muted-foreground">—</span>}</td>
                    <td className="p-2"><Badge variant="outline" className="capitalize">{w.status}</Badge></td>
                    <td className="p-2 text-right font-mono">{fmtINR(w.value)}</td>
                    <td className="p-2 text-right font-mono">{Number(w.retention_pct ?? 0).toFixed(2)}</td>
                    <td className="p-2 text-right font-mono">{fmtINR(w.advance_amount)}</td>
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
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold">{children}</div></CardContent></Card>;
}
function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select className="h-9 rounded-md border bg-background px-2 text-sm capitalize" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
