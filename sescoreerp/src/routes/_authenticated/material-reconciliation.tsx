import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Scale } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/material-reconciliation")({ component: MatReconPage });

type Form = { project_id: string; period_month: string; item_name: string; uom: string; theoretical_qty: string; actual_qty: string; rate: string; remarks: string; };
const monthDefault = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`; };
const empty: Form = { project_id: "", period_month: monthDefault(), item_name: "", uom: "", theoretical_qty: "", actual_qty: "", rate: "", remarks: "" };

function MatReconPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["matrecon"],
    queryFn: async () => (await supabase.from("material_reconciliation").select("*,projects(name)").order("period_month", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.project_id || !f.item_name.trim()) throw new Error("Project and item required");
      const { error } = await supabase.from("material_reconciliation").insert({
        project_id: f.project_id, period_month: f.period_month, item_name: f.item_name.trim(),
        uom: f.uom || null, theoretical_qty: Number(f.theoretical_qty || 0),
        actual_qty: Number(f.actual_qty || 0), rate: Number(f.rate || 0), remarks: f.remarks || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Entry added"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["matrecon"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = data as any[];
  const totalLoss = rows.reduce((s, r) => s + Math.max(0, -Number(r.variance_value ?? 0)), 0);
  const totalGain = rows.reduce((s, r) => s + Math.max(0, Number(r.variance_value ?? 0)), 0);

  return (
    <div>
      <PageHeader title="Material Reconciliation" subtitle="Compare theoretical (BOQ) consumption against actual site issues."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New entry</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Items" value={rows.length} />
        <Kpi label="Net wastage" value={inr(totalLoss)} />
        <Kpi label="Net savings" value={inr(totalGain)} />
        <Kpi label="Net impact" value={inr(totalGain - totalLoss)} accent />
      </div>

      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No entries."}
        columns={[
          { key: "month", header: "Month", cell: (r) => String(r.period_month).slice(0,7) },
          { key: "proj", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
          { key: "item", header: "Item", cell: (r) => (
            <div><div className="font-medium">{r.item_name}</div><div className="text-xs text-muted-foreground">{r.uom ?? ""}</div></div>
          )},
          { key: "th", header: "Theo", cell: (r) => <span className="font-mono">{Number(r.theoretical_qty).toFixed(2)}</span>, hideOnMobile: true },
          { key: "ac", header: "Actual", cell: (r) => <span className="font-mono">{Number(r.actual_qty).toFixed(2)}</span>, hideOnMobile: true },
          { key: "var", header: "Variance", cell: (r) => {
            const v = Number(r.variance_qty ?? 0);
            return <span className={`font-mono ${v < 0 ? "text-red-600" : v > 0 ? "text-emerald-600" : ""}`}>{v.toFixed(2)}</span>;
          }},
          { key: "val", header: "Impact (₹)", cell: (r) => {
            const v = Number(r.variance_value ?? 0);
            return <span className={`font-mono ${v < 0 ? "text-red-600" : v > 0 ? "text-emerald-600" : ""}`}>{inr(v)}</span>;
          }},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle><Scale className="h-4 w-4 inline mr-2" />Reconciliation entry</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Project *</Label>
                <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Month *</Label><Input type="date" value={form.period_month} onChange={(e) => setForm({ ...form, period_month: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Label>Item *</Label><Input value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} placeholder="OPC 53 cement" /></div>
              <div><Label>UOM</Label><Input value={form.uom} onChange={(e) => setForm({ ...form, uom: e.target.value })} placeholder="Bag" /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>Theoretical</Label><Input type="number" step="0.01" value={form.theoretical_qty} onChange={(e) => setForm({ ...form, theoretical_qty: e.target.value })} /></div>
              <div><Label>Actual</Label><Input type="number" step="0.01" value={form.actual_qty} onChange={(e) => setForm({ ...form, actual_qty: e.target.value })} /></div>
              <div><Label>Rate (₹/unit)</Label><Input type="number" step="0.01" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></div>
            </div>
            <div><Label>Remarks</Label><Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Kpi({ label, value, accent }: { label: string; value: React.ReactNode; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-bold mt-0.5">{value}</div>
      </CardContent>
    </Card>
  );
}
function inr(n: number) {
  if (!n && n !== 0) return "—";
  const a = Math.abs(n); const s = n < 0 ? "-" : "";
  if (a >= 10000000) return `${s}₹${(a / 10000000).toFixed(2)}Cr`;
  if (a >= 100000) return `${s}₹${(a / 100000).toFixed(1)}L`;
  return `${s}₹${a.toLocaleString("en-IN")}`;
}
