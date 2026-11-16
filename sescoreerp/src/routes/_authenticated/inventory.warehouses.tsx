import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/inventory/warehouses")({ component: WHPage });

function WHPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>({ name: "", code: "", is_active: true });
  const { data = [], isLoading } = useQuery({ queryKey: ["warehouses"], queryFn: async () => (await supabase.from("warehouses").select("*").order("name")).data ?? [] });
  const save = useMutation({
    mutationFn: async (w: any) => {
      if (!w.name?.trim() || !w.code?.trim()) throw new Error("Name and code required");
      const { id, ...p } = w;
      const { error } = id ? await supabase.from("warehouses").update(p).eq("id", id) : await supabase.from("warehouses").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["warehouses"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  return (
    <div>
      <PageHeader title="Warehouses" subtitle="Stores, sites, and vehicles holding stock."
        action={<Button onClick={() => { setEdit({ name: "", code: "", is_active: true }); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New warehouse</Button>} />
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No warehouses."} columns={[
        { key: "name", header: "Name", cell: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.location ?? "—"}</div></div> },
        { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { key: "in_charge", header: "In-charge", cell: (r) => r.in_charge ?? "—", hideOnMobile: true },
        { key: "active", header: "Status", cell: (r) => r.is_active ? <Badge variant="outline" className="text-emerald-700 border-emerald-500/30">Active</Badge> : <Badge variant="outline">Inactive</Badge> },
        { key: "actions", header: "", cell: (r) => <Button size="sm" variant="ghost" onClick={() => { setEdit(r); setOpen(true); }}><Pencil className="h-4 w-4" /></Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>{edit.id ? "Edit" : "New"} warehouse</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name *"><Input value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Code *"><Input value={edit.code ?? ""} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Location"><Input value={edit.location ?? ""} onChange={(e) => setEdit({ ...edit, location: e.target.value })} /></Field>
            <Field label="In-charge"><Input value={edit.in_charge ?? ""} onChange={(e) => setEdit({ ...edit, in_charge: e.target.value })} /></Field>
          </div>
          <Field label="Active"><label className="flex items-center gap-2 h-9 px-3 border rounded-md text-sm cursor-pointer">
            <input type="checkbox" checked={!!edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Active warehouse
          </label></Field>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => save.mutate(edit)} disabled={save.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
