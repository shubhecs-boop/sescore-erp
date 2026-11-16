import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Pencil, Search, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/inventory/items")({ component: ItemsPage });

function ItemsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>({ name: "", uom: "Nos", current_stock: 0, min_stock: 0 });

  const { data: items = [], isLoading } = useQuery({ queryKey: ["inv-items"], queryFn: async () => (await supabase.from("inventory_items").select("*").order("name")).data ?? [] });
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items as any[];
    return (items as any[]).filter((i) => [i.name, i.item_code, i.category, i.make].some((x) => x?.toLowerCase().includes(s)));
  }, [items, q]);

  const save = useMutation({
    mutationFn: async (it: any) => {
      if (!it.name?.trim()) throw new Error("Name required");
      const { id, ...p } = it;
      const { error } = id ? await supabase.from("inventory_items").update(p).eq("id", id) : await supabase.from("inventory_items").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["inv-items"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Items" subtitle="SKU master across all warehouses."
        action={<Button onClick={() => { setEdit({ name: "", uom: "Nos", current_stock: 0, min_stock: 0 }); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New item</Button>} />

      <div className="relative max-w-md mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search item, code, category…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <ResponsiveTable rows={filtered} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No items."} columns={[
        { key: "name", header: "Item", cell: (r) => (
          <Link to="/inventory/items/$itemId" params={{ itemId: r.id }} className="block">
            <div className="font-medium text-primary">{r.name}</div>
            <div className="text-xs text-muted-foreground">{r.item_code ?? "—"} · {r.make ?? ""}</div>
          </Link>
        )},
        { key: "category", header: "Category", cell: (r) => r.category ?? "—", hideOnMobile: true },
        { key: "stock", header: "Stock", cell: (r) => {
          const low = Number(r.min_stock) > 0 && Number(r.current_stock) < Number(r.min_stock);
          return <span className={low ? "text-amber-600 font-medium inline-flex items-center gap-1" : ""}>{low && <AlertTriangle className="h-3 w-3" />}{Number(r.current_stock)} {r.uom ?? ""}</span>;
        }},
        { key: "min", header: "Min", cell: (r) => Number(r.min_stock ?? 0), hideOnMobile: true },
        { key: "rate", header: "Rate", cell: (r) => r.rate ? `₹${Number(r.rate).toLocaleString("en-IN")}` : "—", hideOnMobile: true },
        { key: "wh", header: "Warehouse", cell: (r) => r.warehouse ? <Badge variant="outline">{r.warehouse}</Badge> : "—", hideOnMobile: true },
        { key: "actions", header: "", cell: (r) => <Button size="sm" variant="ghost" onClick={() => { setEdit(r); setOpen(true); }}><Pencil className="h-4 w-4" /></Button> },
      ]} />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>{edit.id ? "Edit item" : "New item"}</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <Field label="Name *"><Input value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Item code"><Input value={edit.item_code ?? ""} onChange={(e) => setEdit({ ...edit, item_code: e.target.value })} /></Field>
            <Field label="Category"><Input value={edit.category ?? ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })} placeholder="CCTV, Cable, Switch…" /></Field>
            <Field label="Make"><Input value={edit.make ?? ""} onChange={(e) => setEdit({ ...edit, make: e.target.value })} /></Field>
            <Field label="UOM"><Input value={edit.uom ?? ""} onChange={(e) => setEdit({ ...edit, uom: e.target.value })} /></Field>
            <Field label="Current stock"><Input type="number" value={edit.current_stock ?? 0} onChange={(e) => setEdit({ ...edit, current_stock: Number(e.target.value) })} /></Field>
            <Field label="Min stock"><Input type="number" value={edit.min_stock ?? 0} onChange={(e) => setEdit({ ...edit, min_stock: Number(e.target.value) })} /></Field>
            <Field label="Rate (₹)"><Input type="number" value={edit.rate ?? ""} onChange={(e) => setEdit({ ...edit, rate: Number(e.target.value) })} /></Field>
            <Field label="Default warehouse"><Input value={edit.warehouse ?? ""} onChange={(e) => setEdit({ ...edit, warehouse: e.target.value })} /></Field>
          </div>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => save.mutate(edit)} disabled={save.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
