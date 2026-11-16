import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Building2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/companies")({ component: CompaniesPage });

type Form = { id?: string; name: string; code: string; gstin: string; pan: string; address: string; primary_color: string };
const empty: Form = { name: "", code: "", gstin: "", pan: "", address: "", primary_color: "" };

function CompaniesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => (await supabase.from("companies" as never).select("*").order("name")).data ?? [],
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.name.trim() || !f.code.trim()) throw new Error("Name & code required");
      const payload = { name: f.name.trim(), code: f.code.trim().toUpperCase(), gstin: f.gstin || null, pan: f.pan || null, address: f.address || null, primary_color: f.primary_color || null };
      const t = supabase.from("companies" as never) as any;
      const { error } = f.id ? await t.update(payload).eq("id", f.id) : await t.insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["companies"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Companies" subtitle="Legal entities, GSTIN, PAN, branding color."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New company</Button>} />

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No companies yet."}
        columns={[
          { key: "name", header: "Name", cell: (r) => <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-muted-foreground" /><span className="font-medium">{r.name}</span></div> },
          { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: "gstin", header: "GSTIN", cell: (r) => <span className="font-mono text-xs">{r.gstin ?? "—"}</span>, hideOnMobile: true },
          { key: "pan", header: "PAN", cell: (r) => <span className="font-mono text-xs">{r.pan ?? "—"}</span>, hideOnMobile: true },
          { key: "active", header: "Status", cell: (r) => <Badge variant={r.is_active ? "default" : "outline"}>{r.is_active ? "Active" : "Inactive"}</Badge> },
          { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setForm({ id: r.id, name: r.name, code: r.code, gstin: r.gstin ?? "", pan: r.pan ?? "", address: r.address ?? "", primary_color: r.primary_color ?? "" }); setOpen(true); }}>Edit</Button> },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{form.id ? "Edit company" : "New company"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Code *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div><Label>GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
              <div><Label>PAN</Label><Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} /></div>
              <div className="col-span-2"><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
              <div><Label>Primary color</Label><Input type="color" value={form.primary_color || "#000000"} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} /></div>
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
