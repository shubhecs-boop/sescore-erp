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
import { Plus, Calendar, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/inventory/batches")({
  component: () => <RoleGate route="/inventory"><Page /></RoleGate>,
});

function daysTo(d?: string | null) {
  if (!d) return null;
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
}

function Page() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0,10);
  const [f, setF] = useState({ item_id: "", batch_no: "", mfg_date: today, expiry_date: "", qty: "0", warehouse_id: "", remarks: "" });

  const { data: rows = [] } = useQuery({
    queryKey: ["inventory_batches"],
    queryFn: async () => (await supabase.from("inventory_batches").select("*, inventory_items(name,uom), warehouses(name)").order("expiry_date",{ ascending:true, nullsFirst:false }).limit(500)).data ?? [],
  });
  const { data: items = [] } = useQuery({ queryKey: ["items_min"], queryFn: async () => (await supabase.from("inventory_items").select("id,name").order("name")).data ?? [] });
  const { data: warehouses = [] } = useQuery({ queryKey: ["wh_min"], queryFn: async () => (await supabase.from("warehouses").select("id,name").order("name")).data ?? [] });

  const stats = useMemo(() => {
    const total = rows.length;
    const expiring = rows.filter((r: any) => { const d = daysTo(r.expiry_date); return d !== null && d <= 30 && d >= 0; }).length;
    const expired = rows.filter((r: any) => { const d = daysTo(r.expiry_date); return d !== null && d < 0; }).length;
    return { total, expiring, expired };
  }, [rows]);

  const create = useMutation({
    mutationFn: async () => {
      if (!f.item_id || !f.batch_no) throw new Error("Item and batch # required");
      const { error } = await supabase.from("inventory_batches").insert({
        item_id: f.item_id, batch_no: f.batch_no, mfg_date: f.mfg_date || null, expiry_date: f.expiry_date || null,
        qty: Number(f.qty || 0), warehouse_id: f.warehouse_id || null, remarks: f.remarks || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Batch added"); setOpen(false); qc.invalidateQueries({ queryKey: ["inventory_batches"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Batch / Expiry Tracking" subtitle="Lot-level visibility for consumables" action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" />New batch</Button>} />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Kpi label="Batches" value={stats.total} icon={Calendar} />
        <Kpi label="Expiring ≤30d" value={stats.expiring} icon={AlertTriangle} accent />
        <Kpi label="Expired" value={stats.expired} />
      </div>
      <ResponsiveTable rows={rows} rowKey={(r: any) => r.id} columns={[
        { key: "item", header: "Item", cell: (r: any) => r.inventory_items?.name ?? "—" },
        { key: "batch", header: "Batch #", cell: (r: any) => <span className="font-medium">{r.batch_no}</span> },
        { key: "mfg", header: "MFG", cell: (r: any) => r.mfg_date ?? "—", hideOnMobile: true },
        { key: "exp", header: "Expiry", cell: (r: any) => {
          const d = daysTo(r.expiry_date);
          if (d === null) return "—";
          const tone = d < 0 ? "destructive" : d <= 30 ? "secondary" : "outline";
          return <Badge variant={tone as any}>{r.expiry_date}{d < 0 ? ` (expired)` : ` (${d}d)`}</Badge>;
        }},
        { key: "qty", header: "Qty", cell: (r: any) => `${Number(r.qty)} ${r.inventory_items?.uom ?? ""}` },
        { key: "wh", header: "Warehouse", cell: (r: any) => r.warehouses?.name ?? "—", hideOnMobile: true },
      ]} primaryColumn="item" empty="No batches" />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New batch</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Item *</Label>
            <Select value={f.item_id} onValueChange={(v) => setF({ ...f, item_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select item" /></SelectTrigger>
              <SelectContent>{items.map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Batch # *</Label><Input value={f.batch_no} onChange={(e) => setF({ ...f, batch_no: e.target.value })} /></div>
            <div><Label>Qty</Label><Input type="number" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></div>
            <div><Label>MFG date</Label><Input type="date" value={f.mfg_date} onChange={(e) => setF({ ...f, mfg_date: e.target.value })} /></div>
            <div><Label>Expiry date</Label><Input type="date" value={f.expiry_date} onChange={(e) => setF({ ...f, expiry_date: e.target.value })} /></div>
          </div>
          <div><Label>Warehouse</Label>
            <Select value={f.warehouse_id} onValueChange={(v) => setF({ ...f, warehouse_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{warehouses.map((w: any) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Remarks</Label><Input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => create.mutate()} disabled={create.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
function Kpi({ label, value, icon: Icon, accent }: any) {
  return <Card className={accent ? "border-primary/30 bg-primary/5" : ""}><CardContent className="p-3 flex items-center justify-between">
    <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>{Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
  </CardContent></Card>;
}
