import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/cost-centres")({ component: CostCentresPage });

type Form = { id?: string; company_id: string; name: string; code: string; parent_id: string };
const empty: Form = { company_id: "", name: "", code: "", parent_id: "" };

function CostCentresPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data: companies = [] } = useQuery({
    queryKey: ["companies-lookup"],
    queryFn: async () => (await supabase.from("companies" as never).select("id,name").order("name")).data ?? [],
  });
  const { data = [], isLoading } = useQuery({
    queryKey: ["cost-centres"],
    queryFn: async () => (await supabase.from("cost_centres" as never).select("*").order("code")).data ?? [],
  });
  const ccName = (id: string | null) => (data as any[]).find((c) => c.id === id)?.name ?? "—";

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.name.trim() || !f.code.trim()) throw new Error("Name & code required");
      const payload = { company_id: f.company_id || null, name: f.name.trim(), code: f.code.trim().toUpperCase(), parent_id: f.parent_id || null };
      const t = supabase.from("cost_centres" as never) as any;
      const { error } = f.id ? await t.update(payload).eq("id", f.id) : await t.insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["cost-centres"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Cost Centres" subtitle="Hierarchical cost allocation buckets for project P&L."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New cost centre</Button>} />
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No cost centres yet."}
        columns={[
          { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
          { key: "parent", header: "Parent", cell: (r) => ccName(r.parent_id), hideOnMobile: true },
          { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setForm({ id: r.id, company_id: r.company_id ?? "", name: r.name, code: r.code, parent_id: r.parent_id ?? "" }); setOpen(true); }}>Edit</Button> },
        ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{form.id ? "Edit cost centre" : "New cost centre"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Code *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            </div>
            <div><Label>Company</Label>
              <Select value={form.company_id} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>{(companies as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Parent cost centre</Label>
              <Select value={form.parent_id} onValueChange={(v) => setForm({ ...form, parent_id: v })}>
                <SelectTrigger><SelectValue placeholder="None (root)" /></SelectTrigger>
                <SelectContent>{(data as any[]).filter((c) => c.id !== form.id).map((c) => <SelectItem key={c.id} value={c.id}>{c.code} — {c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate(form)} disabled={save.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
