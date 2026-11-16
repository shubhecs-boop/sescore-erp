import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { TrendingUp, TrendingDown } from "lucide-react";

export const Route = createFileRoute("/_authenticated/finance/project-pnl")({
  component: ProjectPnlPage,
});

function ProjectPnlPage() {
  const [q, setQ] = useState("");

  const { data: projects = [] } = useQuery({
    queryKey: ["pnl_projects"],
    queryFn: async () => (await supabase.from("projects").select("id, project_code, name, contract_value, status").order("name")).data ?? [],
  });

  const { data: revenue = [] } = useQuery({
    queryKey: ["pnl_revenue"],
    queryFn: async () => (await supabase.from("gst_invoices").select("project_id, total, paid_amount").eq("doc_type", "tax")).data ?? [],
  });

  const { data: costsPo = [] } = useQuery({
    queryKey: ["pnl_costs_po"],
    queryFn: async () => (await supabase.from("vendor_invoices").select("total_amount, purchase_orders!inner(project_id)")).data ?? [],
  });

  const { data: scBills = [] } = useQuery({
    queryKey: ["pnl_sc"],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("project_id, net_payable")).data ?? [],
  });

  const { data: fuel = [] } = useQuery({
    queryKey: ["pnl_fuel"],
    queryFn: async () => (await supabase.from("equipment_fuel_logs").select("project_id, amount")).data ?? [],
  });

  const rows = useMemo(() => {
    return projects
      .filter((p: any) => !q || (p.name?.toLowerCase().includes(q.toLowerCase()) || p.project_code?.toLowerCase().includes(q.toLowerCase())))
      .map((p: any) => {
        const rev = revenue.filter((r: any) => r.project_id === p.id).reduce((s: number, r: any) => s + Number(r.total || 0), 0);
        const collected = revenue.filter((r: any) => r.project_id === p.id).reduce((s: number, r: any) => s + Number(r.paid_amount || 0), 0);
        const matCost = costsPo.filter((c: any) => c.purchase_orders?.project_id === p.id).reduce((s: number, c: any) => s + Number(c.total_amount || 0), 0);
        const scCost = scBills.filter((b: any) => b.project_id === p.id).reduce((s: number, b: any) => s + Number(b.net_payable || 0), 0);
        const eqCost = fuel.filter((f: any) => f.project_id === p.id).reduce((s: number, f: any) => s + Number(f.amount || 0), 0);
        const totalCost = matCost + scCost + eqCost;
        const margin = rev - totalCost;
        const marginPct = rev > 0 ? Math.round((margin / rev) * 100) : 0;
        return { ...p, rev, collected, matCost, scCost, eqCost, totalCost, margin, marginPct };
      });
  }, [projects, revenue, costsPo, scBills, fuel, q]);

  const totals = useMemo(() => ({
    rev: rows.reduce((s, r) => s + r.rev, 0),
    cost: rows.reduce((s, r) => s + r.totalCost, 0),
    margin: rows.reduce((s, r) => s + r.margin, 0),
  }), [rows]);

  return (
    <div className="space-y-4">
      <PageHeader title="Project P&L" subtitle="Revenue, costs and margin per project" />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Revenue</div><div className="text-xl font-semibold">₹{totals.rev.toLocaleString("en-IN")}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Cost</div><div className="text-xl font-semibold">₹{totals.cost.toLocaleString("en-IN")}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Net Margin</div><div className={`text-xl font-semibold flex items-center gap-1 ${totals.margin >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
          {totals.margin >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}₹{totals.margin.toLocaleString("en-IN")}
        </div></CardContent></Card>
      </div>

      <Input placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-md" />

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: "Project", cell: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.project_code}</div></div> },
          { key: "contract", header: "Contract", cell: (r) => r.contract_value ? `₹${Number(r.contract_value).toLocaleString("en-IN")}` : "—" },
          { key: "rev", header: "Revenue", cell: (r) => `₹${r.rev.toLocaleString("en-IN")}` },
          { key: "matCost", header: "Material", cell: (r) => `₹${r.matCost.toLocaleString("en-IN")}` },
          { key: "scCost", header: "Subcontract", cell: (r) => `₹${r.scCost.toLocaleString("en-IN")}` },
          { key: "eqCost", header: "Equipment", cell: (r) => `₹${r.eqCost.toLocaleString("en-IN")}` },
          { key: "margin", header: "Margin", cell: (r) => <span className={r.margin >= 0 ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"}>₹{r.margin.toLocaleString("en-IN")}</span> },
          { key: "pct", header: "Margin %", cell: (r) => <Badge variant={r.marginPct < 0 ? "destructive" : r.marginPct < 10 ? "outline" : "secondary"}>{r.marginPct}%</Badge> },
        ]}
        primaryColumn="name"
      />
    </div>
  );
}
