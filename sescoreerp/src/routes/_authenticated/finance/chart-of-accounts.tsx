import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Pencil, Loader2, BookOpen } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_authenticated/finance/chart-of-accounts")({
  component: withRoleGate("/finance/chart-of-accounts", CoaPage),
});

interface Acc { id: string; code: string; name: string; type: "asset"|"liability"|"equity"|"income"|"expense"; is_active: boolean; }
const TYPES = ["asset","liability","equity","income","expense"];
const TYPE_COLORS: Record<string,string> = {
  asset: "bg-emerald-100 text-emerald-700",
  liability: "bg-rose-100 text-rose-700",
  equity: "bg-violet-100 text-violet-700",
  income: "bg-blue-100 text-blue-700",
  expense: "bg-amber-100 text-amber-700",
};

function CoaPage() {
  const [rows, setRows] = useState<Acc[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Acc | null>(null);
  const blank: Acc = { id: "", code: "", name: "", type: "expense" as const, is_active: true };
  const [form, setForm] = useState<Acc>(blank);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("chart_of_accounts").select("*").order("code");
    setRows((data ?? []) as Acc[]); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.code.trim() || !form.name.trim()) return toast.error("Code and name required");
    const payload = { code: form.code.trim(), name: form.name.trim(), type: form.type, is_active: form.is_active };
    const { error } = editing ? await supabase.from("chart_of_accounts").update(payload).eq("id", editing.id)
      : await supabase.from("chart_of_accounts").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Saved"); setOpen(false); load();
  };

  return (
    <ListPageShell title="Chart of Accounts" subtitle="Double-entry general ledger account master.">
      <div className="flex justify-end mb-4">
        <Button onClick={() => { setEditing(null); setForm(blank); setOpen(true); }}><Plus className="h-4 w-4 mr-1" /> New account</Button>
      </div>
      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : rows.length === 0 ? <EmptyState icon={BookOpen} title="No accounts" description="Seed accounts on first use." />
        : (
          <Card><CardContent className="p-0">
            <div className="divide-y">
              {rows.map((a) => (
                <div key={a.id} className="p-3 flex items-center gap-3">
                  <span className="font-mono text-sm w-16">{a.code}</span>
                  <span className="flex-1 text-sm">{a.name}</span>
                  <Badge variant="secondary" className={TYPE_COLORS[a.type]}>{a.type}</Badge>
                  {!a.is_active && <Badge variant="outline">inactive</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(a); setForm(a); setOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                </div>
              ))}
            </div>
          </CardContent></Card>
        )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Edit account" : "New account"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Code *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div className="col-span-2"><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            </div>
            <div>
              <Label>Type</Label>
              <select className="block w-full h-10 rounded-md border bg-background px-3 text-sm" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Acc["type"] })}>
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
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
