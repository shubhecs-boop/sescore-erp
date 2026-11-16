import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, BarChart3 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/budget-vs-actual")({
  component: BudgetVsActualPage,
});

const CATEGORIES = ["material", "labour", "equipment", "overhead", "subcontract", "other"];

function BudgetVsActualPage() {
  const qc = useQueryClient();
  const [projectId, setProjectId] = useState<string>("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: "material", line_item: "", budget_amount: "" });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects_min_budget"],
    queryFn: async () => (await supabase.from("projects").select("id,name,project_code").order("name")).data ?? [],
  });

  const { data: budgets = [] } = useQuery({
    queryKey: ["project_budgets", projectId],
    enabled: !!projectId,
    queryFn: async () => (await supabase.from("project_budgets").select("*").eq("project_id", projectId)).data ?? [],
  });

  // actuals: from vendor_invoices (project-tagged via po -> project_id) and bills + sc_ra_bills + equipment_fuel_logs.
  // Simplified: pull vendor_invoices linked to POs whose project_id = projectId.
  const { data: actuals = [] } = useQuery({
    queryKey: ["budget_actuals", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      // Material/subcontract via vendor_invoices (po -> project)
      const { data: bills } = await supabase
        .from("vendor_invoices")
        .select("total_amount, purchase_orders!inner(project_id, category)")
        .eq("purchase_orders.project_id", projectId);
      // Labour from sc_ra_bills (subcontractor RA bills tied to project)
      const { data: scBills } = await supabase
        .from("sc_ra_bills")
        .select("net_payable, project_id")
        .eq("project_id", projectId);
      // Equipment fuel
      const { data: fuel } = await supabase
        .from("equipment_fuel_logs")
        .select("amount, project_id")
        .eq("project_id", projectId);
      return { bills: bills ?? [], scBills: scBills ?? [], fuel: fuel ?? [] };
    },
  });

  const variance = useMemo(() => {
    const sumByCat: Record<string, number> = { material: 0, labour: 0, equipment: 0, overhead: 0, subcontract: 0, other: 0 };
    const a: any = actuals;
    (a?.bills ?? []).forEach((b: any) => { sumByCat["material"] += Number(b.total_amount || 0); });
    (a?.scBills ?? []).forEach((b: any) => { sumByCat["subcontract"] += Number(b.net_payable || 0); });
    (a?.fuel ?? []).forEach((f: any) => { sumByCat["equipment"] += Number(f.amount || 0); });
    return sumByCat;
  }, [actuals]);

  const rolledUp = useMemo(() => {
    const byCat: Record<string, { budget: number; line_items: any[] }> = {};
    CATEGORIES.forEach((c) => (byCat[c] = { budget: 0, line_items: [] }));
    (budgets ?? []).forEach((b: any) => {
      byCat[b.category].budget += Number(b.budget_amount || 0);
      byCat[b.category].line_items.push(b);
    });
    return CATEGORIES.map((c) => ({
      category: c,
      budget: byCat[c].budget,
      actual: variance[c] || 0,
      variance: byCat[c].budget - (variance[c] || 0),
      pct: byCat[c].budget > 0 ? Math.round(((variance[c] || 0) / byCat[c].budget) * 100) : 0,
    }));
  }, [budgets, variance]);

  const totalBudget = rolledUp.reduce((s, r) => s + r.budget, 0);
  const totalActual = rolledUp.reduce((s, r) => s + r.actual, 0);

  const create = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("Select a project first");
      if (!form.line_item || !form.budget_amount) throw new Error("Line item and amount required");
      const { error } = await supabase.from("project_budgets").insert({
        project_id: projectId,
        category: form.category,
        line_item: form.line_item,
        budget_amount: Number(form.budget_amount),
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Budget line added");
      setOpen(false);
      setForm({ category: "material", line_item: "", budget_amount: "" });
      qc.invalidateQueries({ queryKey: ["project_budgets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Budget vs Actual" subtitle="Project-wise spend against approved budget" action={
        <Button onClick={() => setOpen(true)} disabled={!projectId}><Plus className="h-4 w-4 mr-1" /> Add Budget Line</Button>
      } />

      <Card><CardContent className="p-4">
        <Label>Project</Label>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger className="max-w-md"><SelectValue placeholder="Select a project" /></SelectTrigger>
          <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.project_code} — {p.name}</SelectItem>)}</SelectContent>
        </Select>
      </CardContent></Card>

      {projectId && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Budget</div><div className="text-xl font-semibold">₹{totalBudget.toLocaleString("en-IN")}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total Actual</div><div className="text-xl font-semibold">₹{totalActual.toLocaleString("en-IN")}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Variance</div><div className={`text-xl font-semibold ${totalBudget - totalActual < 0 ? "text-rose-600" : "text-emerald-600"}`}>₹{(totalBudget - totalActual).toLocaleString("en-IN")}</div></CardContent></Card>
          </div>

          <ResponsiveTable
            rows={rolledUp}
            rowKey={(r) => r.category}
            columns={[
              { key: "cat", header: "Category", cell: (r) => <span className="capitalize font-medium">{r.category}</span> },
              { key: "budget", header: "Budget", cell: (r) => `₹${r.budget.toLocaleString("en-IN")}` },
              { key: "actual", header: "Actual", cell: (r) => `₹${r.actual.toLocaleString("en-IN")}` },
              { key: "variance", header: "Variance", cell: (r) => <span className={r.variance < 0 ? "text-rose-600" : "text-emerald-600"}>₹{r.variance.toLocaleString("en-IN")}</span> },
              { key: "pct", header: "Utilised %", cell: (r) => <Badge variant={r.pct > 100 ? "destructive" : r.pct > 80 ? "outline" : "secondary"}>{r.pct}%</Badge> },
            ]}
            primaryColumn="cat"
            empty={<div className="flex flex-col items-center gap-2"><BarChart3 className="h-8 w-8 text-muted-foreground" /><div>No budget set for this project</div></div>}
          />
        </>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add Budget Line</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Line Item *</Label><Input value={form.line_item} onChange={(e) => setForm({ ...form, line_item: e.target.value })} /></div>
            <div><Label>Budget Amount *</Label><Input type="number" value={form.budget_amount} onChange={(e) => setForm({ ...form, budget_amount: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>{create.isPending ? "Saving…" : "Save"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
