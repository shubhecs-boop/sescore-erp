import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/inventory/stores-indents")({
  component: () => <RoleGate route="/inventory"><Page /></RoleGate>,
});

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ indent_no: "", project_id: "", required_by: new Date().toISOString().slice(0,10), status: "open", remarks: "", description: "", qty: "1", uom: "Nos", urgency: "normal" });

  const { data: rows = [] } = useQuery({
    queryKey: ["stores_indents"],
    queryFn: async () => (await supabase.from("stores_indents").select("*, projects(name,project_code), stores_indent_items(id,description,qty,uom,urgency)").order("created_at",{ ascending:false }).limit(500)).data ?? [],
  });
  const { data: projects = [] } = useQuery({ queryKey: ["projects_min"], queryFn: async () => (await supabase.from("projects").select("id,name,project_code").order("name")).data ?? [] });

  const create = useMutation({
    mutationFn: async () => {
      if (!f.indent_no) throw new Error("Indent # required");
      if (!f.description) throw new Error("Add at least one item");
      const { data: ind, error } = await supabase.from("stores_indents").insert({
        indent_no: f.indent_no, project_id: f.project_id || null, required_by: f.required_by, status: f.status, remarks: f.remarks || null,
      } as any).select("id").single();
      if (error) throw error;
      const { error: le } = await supabase.from("stores_indent_items").insert({
        indent_id: ind.id, description: f.description, qty: Number(f.qty || 0), uom: f.uom, urgency: f.urgency,
      } as any);
      if (le) throw le;
    },
    onSuccess: () => { toast.success("Indent raised"); setOpen(false); qc.invalidateQueries({ queryKey: ["stores_indents"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Stores Indents (Site)" subtitle="Site-originated requests that consolidate to Procurement Indents" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />Raise indent</Button>} />
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "no", header: "Indent #", cell: (r: any) => <span className="font-medium">{r.indent_no}</span> },
        { key: "project", header: "Project", cell: (r: any) => r.projects ? `${r.projects.project_code ?? ""} ${r.projects.name}` : "—" },
        { key: "items", header: "Items", cell: (r: any) => r.stores_indent_items?.length ?? 0 },
        { key: "req", header: "Required by", cell: (r: any) => r.required_by ?? "—", hideOnMobile: true },
        { key: "status", header: "Status", cell: (r: any) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
      ]} primaryColumn="no" empty={<div className="flex flex-col items-center gap-2"><ClipboardList className="h-8 w-8 text-muted-foreground" />No indents yet</div>} />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>Raise stores indent</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Indent # *</Label><Input value={f.indent_no} onChange={(e) => setF({ ...f, indent_no: e.target.value })} placeholder="SI-2025-001" /></div>
            <div><Label>Required by</Label><Input type="date" value={f.required_by} onChange={(e) => setF({ ...f, required_by: e.target.value })} /></div>
          </div>
          <div><Label>Project</Label>
            <Select value={f.project_id} onValueChange={(v) => setF({ ...f, project_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.project_code} — {p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="border-t pt-3 space-y-2">
            <div className="text-sm font-medium">Item</div>
            <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Description" />
            <div className="grid grid-cols-3 gap-2">
              <Input value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="Qty" type="number" />
              <Input value={f.uom} onChange={(e) => setF({ ...f, uom: e.target.value })} placeholder="UOM" />
              <Select value={f.urgency} onValueChange={(v) => setF({ ...f, urgency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["low","normal","high","urgent"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Remarks</Label><Textarea rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => create.mutate()} disabled={create.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
