import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, AlertTriangle, ArrowDown, ArrowUp, ArrowLeftRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inventory/items/$itemId")({ component: ItemDetail });

function ItemDetail() {
  const { itemId } = Route.useParams();

  const { data: item } = useQuery({
    queryKey: ["inv-item", itemId],
    queryFn: async () => (await supabase.from("inventory_items").select("*").eq("id", itemId).maybeSingle()).data as any,
  });

  // Per-warehouse stock from inventory_stock joined with item_master via name match (best-effort)
  const { data: imItem } = useQuery({
    queryKey: ["item-master-by-name", item?.name],
    enabled: !!item?.name,
    queryFn: async () => (await supabase.from("item_master").select("id").eq("name", item.name).maybeSingle()).data as any,
  });

  const { data: stockRows = [] } = useQuery({
    queryKey: ["item-stock", imItem?.id],
    enabled: !!imItem?.id,
    queryFn: async () => (await supabase
      .from("inventory_stock")
      .select("qty,reserved_qty,warehouses(name,code)")
      .eq("item_id", imItem.id)).data ?? [],
  });

  const { data: moves = [] } = useQuery({
    queryKey: ["item-moves", imItem?.id],
    enabled: !!imItem?.id,
    queryFn: async () => (await supabase
      .from("stock_movements")
      .select("id,qty,movement_type,reference,moved_at,from:warehouses!stock_movements_from_warehouse_fkey(name,code),to:warehouses!stock_movements_to_warehouse_fkey(name,code)")
      .eq("item_id", imItem.id)
      .order("moved_at", { ascending: false })
      .limit(50)).data ?? [],
  });

  const { data: serials = [] } = useQuery({
    queryKey: ["item-serials", imItem?.id],
    enabled: !!imItem?.id,
    queryFn: async () => (await supabase
      .from("item_serials")
      .select("id,serial_no,mac_address,status,warranty_expires,warehouses(name)")
      .eq("item_id", imItem.id)
      .order("created_at", { ascending: false })
      .limit(50)).data ?? [],
  });

  const totalStock = (stockRows as any[]).reduce((s, r) => s + Number(r.qty), 0);
  const isLow = item?.min_stock > 0 && Number(item?.current_stock ?? 0) < Number(item.min_stock);

  return (
    <div>
      <Link to="/inventory/items" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to items
      </Link>
      <PageHeader title={item?.name ?? "Item"} subtitle={item?.item_code ? `${item.item_code} · ${item.category ?? ""}` : item?.category ?? ""} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Mini label="Total stock" value={`${totalStock || Number(item?.current_stock ?? 0)} ${item?.uom ?? ""}`} tone={isLow ? "warn" : undefined} />
        <Mini label="Min stock" value={`${Number(item?.min_stock ?? 0)} ${item?.uom ?? ""}`} />
        <Mini label="Rate" value={item?.rate ? `₹${Number(item.rate).toLocaleString("en-IN")}` : "—"} />
        <Mini label="Make" value={item?.make ?? "—"} />
      </div>

      {isLow && (
        <Card className="mb-4 border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-3 flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Stock is below minimum — consider raising an indent.
          </CardContent>
        </Card>
      )}

      <h3 className="text-sm font-semibold mb-2">Stock by warehouse</h3>
      <Card className="mb-6">
        <CardContent className="p-0">
          {stockRows.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6 text-center">No per-warehouse stock recorded yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase">
                <tr><th className="text-left p-2.5">Warehouse</th><th className="text-right p-2.5">On hand</th><th className="text-right p-2.5">Reserved</th><th className="text-right p-2.5">Available</th></tr>
              </thead>
              <tbody>
                {(stockRows as any[]).map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-2.5">{r.warehouses?.name ?? "—"} <span className="text-xs text-muted-foreground font-mono">{r.warehouses?.code}</span></td>
                    <td className="p-2.5 text-right font-medium">{Number(r.qty)}</td>
                    <td className="p-2.5 text-right text-muted-foreground">{Number(r.reserved_qty ?? 0)}</td>
                    <td className="p-2.5 text-right">{Number(r.qty) - Number(r.reserved_qty ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <h3 className="text-sm font-semibold mb-2">Recent movements</h3>
      <Card className="mb-6">
        <CardContent className="p-0">
          {moves.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6 text-center">No movements yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase">
                <tr><th className="text-left p-2.5">When</th><th className="text-left p-2.5">Type</th><th className="text-left p-2.5">From → To</th><th className="text-right p-2.5">Qty</th><th className="text-left p-2.5">Reference</th></tr>
              </thead>
              <tbody>
                {(moves as any[]).map((m) => {
                  const Icon = m.movement_type === "receipt" ? ArrowDown : m.movement_type === "issue" ? ArrowUp : ArrowLeftRight;
                  return (
                    <tr key={m.id} className="border-t">
                      <td className="p-2.5 text-xs">{new Date(m.moved_at).toLocaleString("en-IN")}</td>
                      <td className="p-2.5"><Badge variant="outline" className="capitalize"><Icon className="h-3 w-3 mr-1" />{m.movement_type}</Badge></td>
                      <td className="p-2.5 text-xs">{m.from?.name ?? "—"} → {m.to?.name ?? "—"}</td>
                      <td className="p-2.5 text-right font-medium">{Number(m.qty)}</td>
                      <td className="p-2.5 text-xs text-muted-foreground">{m.reference ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {serials.length > 0 && (
        <>
          <h3 className="text-sm font-semibold mb-2">Serials & MAC</h3>
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase">
                  <tr><th className="text-left p-2.5">Serial</th><th className="text-left p-2.5">MAC</th><th className="text-left p-2.5">Status</th><th className="text-left p-2.5">Warehouse</th><th className="text-left p-2.5">Warranty</th></tr>
                </thead>
                <tbody>
                  {(serials as any[]).map((s) => (
                    <tr key={s.id} className="border-t">
                      <td className="p-2.5 font-mono text-xs">{s.serial_no}</td>
                      <td className="p-2.5 font-mono text-xs">{s.mac_address ?? "—"}</td>
                      <td className="p-2.5"><Badge variant="outline" className="capitalize">{s.status}</Badge></td>
                      <td className="p-2.5">{s.warehouses?.name ?? "—"}</td>
                      <td className="p-2.5 text-xs">{s.warranty_expires ? new Date(s.warranty_expires).toLocaleDateString("en-IN") : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: any; tone?: "warn" }) {
  return (
    <Card className={tone === "warn" ? "border-amber-500/40 bg-amber-500/5" : ""}>
      <CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-semibold mt-0.5">{value}</div></CardContent>
    </Card>
  );
}
