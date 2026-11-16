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

export const Route = createFileRoute("/_authenticated/admin/branches")({ component: BranchesPage });

type Form = { id?: string; company_id: string; name: string; code: string; address: string; gstin: string };
const empty: Form = { company_id: "", name: "", code: "", address: "", gstin: "" };

function BranchesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data: companies = [] } = useQuery({
    queryKey: ["companies-lookup"],
    queryFn: async () => (await supabase.from("companies" as never).select("id,name").order("name")).data ?? [],
  });
  const { data = [], isLoading } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => (await supabase.from("branches" as never).select("*").order("name")).data ?? [],
  });
  const companyName = (id: string) => (companies as any[]).find((c) => c.id === id)?.name ?? "—";

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.name.trim() || !f.code.trim() || !f.company_id) throw new Error("Company, name & code required");
      const payload = { company_id: f.company_id, name: f.name.trim(), code: f.code.trim().toUpperCase(), address: f.address || null, gstin: f.gstin || null };
      const t = supabase.from("branches" as never) as any;
      const { error } = f.id ? await t.update(payload).eq("id", f.id) : await t.insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["branches"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Branches" subtitle="Operating locations per company with GSTIN."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New branch</Button>} />
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No branches yet."}
        columns={[
          { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
          { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: "co", header: "Company", cell: (r) => companyName(r.company_id), hideOnMobile: true },
          { key: "gstin", header: "GSTIN", cell: (r) => <span className="font-mono text-xs">{r.gstin ?? "—"}</span>, hideOnMobile: true },
          { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setForm({ id: r.id, company_id: r.company_id ?? "", name: r.name, code: r.code, address: r.address ?? "", gstin: r.gstin ?? "" }); setOpen(true); }}>Edit</Button> },
        ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{form.id ? "Edit branch" : "New branch"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Company *</Label>
              <Select value={form.company_id} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                <SelectContent>{(companies as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Code *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div><Label>GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
              <div className="col-span-2"><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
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
