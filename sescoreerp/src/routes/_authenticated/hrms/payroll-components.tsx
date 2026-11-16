import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Wallet } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_authenticated/hrms/payroll-components")({
  component: withRoleGate("/hrms/payroll-components", ComponentsPage),
});

interface PC { id: string; name: string; kind: string; calc_type: string; value: number; is_taxable: boolean; is_active: boolean; }
const KINDS = ["earning","deduction","reimbursement"];
const CALC = [
  { v: "fixed", l: "Fixed amount" },
  { v: "percent_of_basic", l: "% of basic" },
  { v: "percent_of_gross", l: "% of gross" },
];
const KIND_COLORS: Record<string,string> = {
  earning: "bg-emerald-100 text-emerald-700",
  deduction: "bg-rose-100 text-rose-700",
  reimbursement: "bg-blue-100 text-blue-700",
};

function ComponentsPage() {
  const [rows, setRows] = useState<PC[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PC | null>(null);
  const blank: PC = { id: "", name: "", kind: "earning", calc_type: "fixed", value: 0, is_taxable: true, is_active: true };
  const [form, setForm] = useState<PC>(blank);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("payroll_components").select("*").order("kind").order("name");
    setRows((data ?? []) as PC[]); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.name.trim()) return toast.error("Name required");
    const payload = { name: form.name.trim(), kind: form.kind, calc_type: form.calc_type, value: form.value, is_taxable: form.is_taxable, is_active: form.is_active };
    const { error } = editing ? await supabase.from("payroll_components").update(payload).eq("id", editing.id)
      : await supabase.from("payroll_components").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Saved"); setOpen(false); load();
  };

  return (
    <ListPageShell title="Payroll Components" subtitle="Custom earnings, deductions and reimbursements applied to payroll runs.">
      <div className="flex justify-end mb-4">
        <Button onClick={() => { setEditing(null); setForm(blank); setOpen(true); }}><Plus className="h-4 w-4 mr-1" /> New component</Button>
      </div>
      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : rows.length === 0 ? <EmptyState icon={Wallet} title="No components" description="Add allowances, reimbursements or recurring deductions." />
        : (
          <Card><CardContent className="p-0">
            <div className="divide-y">
              {rows.map((c) => (
                <div key={c.id} className="p-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {CALC.find((x) => x.v === c.calc_type)?.l} · {c.calc_type === "fixed" ? "₹" + c.value : c.value + "%"}
                      {c.is_taxable ? " · taxable" : " · non-taxable"}
                    </p>
                  </div>
                  <Badge variant="secondary" className={KIND_COLORS[c.kind]}>{c.kind}</Badge>
                  {!c.is_active && <Badge variant="outline">inactive</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(c); setForm(c); setOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                </div>
              ))}
            </div>
          </CardContent></Card>
        )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Edit component" : "New component"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Kind</Label>
                <select className="block w-full h-10 rounded-md border bg-background px-3 text-sm" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              <div>
                <Label>Calculation</Label>
                <select className="block w-full h-10 rounded-md border bg-background px-3 text-sm" value={form.calc_type} onChange={(e) => setForm({ ...form, calc_type: e.target.value })}>
                  {CALC.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
                </select>
              </div>
            </div>
            <div><Label>Value {form.calc_type !== "fixed" && "(%)"}</Label><Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} /></div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_taxable} onChange={(e) => setForm({ ...form, is_taxable: e.target.checked })} /> Taxable
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  );
}
