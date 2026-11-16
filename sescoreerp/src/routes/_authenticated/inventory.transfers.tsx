import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { recordStockMovement } from "@/lib/inventory.functions";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/inventory/transfers")({ component: TransfersPage });

function TransfersPage() {
  const qc = useQueryClient();
  const transferFn = useServerFn(recordStockMovement);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ item_id: "", from_warehouse: "", to_warehouse: "", qty: 0, reference: "" });

  const { data: moves = [], isLoading } = useQuery({
    queryKey: ["stock-moves"],
    queryFn: async () => (await supabase
      .from("stock_movements")
      .select("id,qty,movement_type,reference,moved_at,item_master(name,code),from:warehouses!stock_movements_from_warehouse_fkey(name),to:warehouses!stock_movements_to_warehouse_fkey(name)")
      .order("moved_at", { ascending: false }).limit(100)).data ?? [],
  });
  const { data: items = [] } = useQuery({ queryKey: ["item-master-mini"], queryFn: async () => (await supabase.from("item_master").select("id,name,code,uom").eq("is_active", true).order("name")).data ?? [] });
  const { data: whs = [] } = useQuery({ queryKey: ["wh-mini"], queryFn: async () => (await supabase.from("warehouses").select("id,name,code").eq("is_active", true).order("name")).data ?? [] });

  const transfer = useMutation({
    mutationFn: () => transferFn({ data: {
      item_id: form.item_id, from_warehouse: form.from_warehouse, to_warehouse: form.to_warehouse,
      qty: Number(form.qty), movement_type: "transfer", reference: form.reference || null,
    }}),
    onSuccess: () => { toast.success("Transfer posted to stock"); setOpen(false); setForm({ item_id: "", from_warehouse: "", to_warehouse: "", qty: 0, reference: "" }); qc.invalidateQueries({ queryKey: ["stock-moves"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Stock Transfers" subtitle="Move material between warehouses with full audit trail."
        action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />New transfer</Button>} />
      <ResponsiveTable rows={moves as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No movements yet."} columns={[
        { key: "date", header: "When", cell: (r) => r.moved_at ? new Date(r.moved_at).toLocaleString("en-IN") : "—" },
        { key: "item", header: "Item", cell: (r) => r.item_master?.name ?? "—" },
        { key: "type", header: "Type", cell: (r) => <span className="capitalize">{r.movement_type}</span> },
        { key: "flow", header: "From → To", cell: (r) => <span className="text-xs"><ArrowLeftRight className="h-3 w-3 inline mr-1" />{r.from?.name ?? "—"} → {r.to?.name ?? "—"}</span>, hideOnMobile: true },
        { key: "qty", header: "Qty", cell: (r) => Number(r.qty) },
        { key: "ref", header: "Ref", cell: (r) => r.reference ?? "—", hideOnMobile: true },
      ]} />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>New stock transfer</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <Field label="Item *">
            <select className="h-9 w-full border rounded-md bg-background px-2 text-sm" value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
              <option value="">Select…</option>{(items as any[]).map((i) => <option key={i.id} value={i.id}>{i.name} {i.code ? `(${i.code})` : ""} {i.uom ?? ""}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From warehouse *">
              <select className="h-9 w-full border rounded-md bg-background px-2 text-sm" value={form.from_warehouse} onChange={(e) => setForm({ ...form, from_warehouse: e.target.value })}>
                <option value="">Select…</option>{(whs as any[]).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <Field label="To warehouse *">
              <select className="h-9 w-full border rounded-md bg-background px-2 text-sm" value={form.to_warehouse} onChange={(e) => setForm({ ...form, to_warehouse: e.target.value })}>
                <option value="">Select…</option>{(whs as any[]).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <Field label="Quantity *"><Input type="number" min={1} value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} /></Field>
            <Field label="Reference"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="WO #, MR #…" /></Field>
          </div>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => transfer.mutate()} disabled={transfer.isPending}>Record transfer</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
