import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Boxes, Warehouse, ArrowLeftRight, ScanBarcode, AlertTriangle, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inventory/")({ component: InvHub });

function InvHub() {
  const { data: kpis } = useQuery({
    queryKey: ["inv-kpis"],
    queryFn: async () => {
      const [items, wh, lowStock] = await Promise.all([
        supabase.from("inventory_items").select("id,current_stock,min_stock,rate"),
        supabase.from("warehouses").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("inventory_items").select("id,name,current_stock,min_stock").gt("min_stock", 0),
      ]);
      const allItems = items.data ?? [];
      const value = allItems.reduce((s, i: any) => s + Number(i.current_stock ?? 0) * Number(i.rate ?? 0), 0);
      const low = (lowStock.data ?? []).filter((i: any) => Number(i.current_stock) < Number(i.min_stock));
      return { items: allItems.length, warehouses: wh.count ?? 0, value, low };
    },
  });

  return (
    <div>
      <PageHeader title="Inventory & Warehouse" subtitle="Multi-warehouse stock with serial tracking and transfers." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Kpi label="SKUs" value={kpis?.items ?? "—"} icon={Boxes} to="/inventory/items" />
        <Kpi label="Warehouses" value={kpis?.warehouses ?? "—"} icon={Warehouse} to="/inventory/warehouses" />
        <Kpi label="Stock value" value={kpis ? `₹${(kpis.value/100000).toFixed(1)}L` : "—"} icon={Boxes} accent />
        <Kpi label="Below min" value={kpis?.low?.length ?? "—"} icon={AlertTriangle} />
      </div>

      {kpis?.low && kpis.low.length > 0 && (
        <Card className="mb-6 border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2"><AlertTriangle className="h-4 w-4 text-amber-600" /><h3 className="font-semibold">Low-stock alerts</h3></div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {kpis.low.slice(0, 12).map((i: any) => (
                <Link key={i.id} to="/inventory/items/$itemId" params={{ itemId: i.id }} className="text-sm border rounded-md p-2 hover:bg-background flex justify-between">
                  <span>{i.name}</span><span className="text-xs text-amber-700">{i.current_stock} / {i.min_stock}</span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <QuickCard to="/inventory/items" icon={Boxes} title="Items" desc="SKU master with stock, min/max." />
        <QuickCard to="/inventory/warehouses" icon={Warehouse} title="Warehouses" desc="Stores, sites, vehicles." />
        <QuickCard to="/inventory/transfers" icon={ArrowLeftRight} title="Transfers" desc="Move stock between warehouses." />
        <QuickCard to="/inventory/serials" icon={ScanBarcode} title="Serials & MAC" desc="Search by serial/MAC for cameras, NVRs." />
      </div>
    </div>
  );
}
function Kpi({ label, value, icon: Icon, to, accent }: any) {
  const inner = <Card className={accent ? "border-primary/30 bg-primary/5" : ""}><CardContent className="p-3 flex items-center justify-between">
    <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div><Icon className="h-5 w-5 text-muted-foreground" />
  </CardContent></Card>;
  return to ? <Link to={to}>{inner}</Link> : inner;
}
function QuickCard({ to, icon: Icon, title, desc }: any) {
  return <Link to={to}><Card className="hover:border-primary/40 h-full"><CardContent className="p-4 flex items-start gap-3">
    <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary shrink-0"><Icon className="h-5 w-5" /></div>
    <div><div className="font-semibold flex items-center gap-1">{title}<ArrowRight className="h-3.5 w-3.5" /></div><p className="text-xs text-muted-foreground mt-1">{desc}</p></div>
  </CardContent></Card></Link>;
}
