import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Boxes, IndianRupee } from "lucide-react";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/inventory/valuation")({
  component: () => <RoleGate route="/inventory"><Page /></RoleGate>,
});

function Page() {
  const [method, setMethod] = useState<"wa" | "fifo">("wa");
  const { data: items = [] } = useQuery({
    queryKey: ["inv_val"],
    queryFn: async () => (await supabase.from("inventory_items").select("id,name,item_code,category,current_stock,min_stock,rate,uom").order("name")).data ?? [],
  });

  const enriched = useMemo(() => {
    return (items as any[]).map((i) => {
      const qty = Number(i.current_stock || 0);
      const rate = Number(i.rate || 0);
      const value = qty * rate;
      // For "fifo" UI parity we just label — true FIFO needs batch layers; this card uses item rate.
      return { ...i, qty, rate, value };
    });
  }, [items]);

  const total = enriched.reduce((s, r: any) => s + r.value, 0);
  const skus = enriched.length;
  const zeros = enriched.filter((r: any) => r.qty <= 0).length;
  const low = enriched.filter((r: any) => Number(r.min_stock) > 0 && r.qty < Number(r.min_stock)).length;

  return (
    <div className="space-y-4">
      <PageHeader title="Inventory Valuation" subtitle="Stock value per item — currently weighted-average from item rate. FIFO requires batch cost layers." action={
        <div className="flex gap-2">
          <Button size="sm" variant={method==="wa"?"default":"outline"} onClick={() => setMethod("wa")}>Weighted Avg</Button>
          <Button size="sm" variant="outline" disabled title="Enable batch cost tracking on inventory_batches to use FIFO valuation">FIFO (needs batch costs)</Button>
        </div>
      } />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="SKUs" value={skus} icon={Boxes} />
        <Kpi label="Total value" value={`₹${(total/100000).toFixed(1)}L`} icon={IndianRupee} accent />
        <Kpi label="Zero stock" value={zeros} />
        <Kpi label="Below min" value={low} />
      </div>
      <ResponsiveTable rows={enriched} rowKey={(r: any) => r.id} columns={[
        { key: "name", header: "Item", cell: (r: any) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.item_code ?? "—"}</div></div> },
        { key: "cat", header: "Category", cell: (r: any) => r.category ?? "—", hideOnMobile: true },
        { key: "qty", header: "Qty", cell: (r: any) => `${r.qty} ${r.uom ?? ""}` },
        { key: "rate", header: "Rate", cell: (r: any) => `₹${r.rate.toLocaleString("en-IN")}`, hideOnMobile: true },
        { key: "value", header: "Value", cell: (r: any) => <span className="font-medium">₹{r.value.toLocaleString("en-IN")}</span> },
        { key: "method", header: "", cell: () => <Badge variant="outline" className="uppercase">{method}</Badge>, hideOnMobile: true },
      ]} primaryColumn="name" empty="No items" />
    </div>
  );
}
function Kpi({ label, value, icon: Icon, accent }: any) {
  return <Card className={accent ? "border-primary/30 bg-primary/5" : ""}><CardContent className="p-3 flex items-center justify-between">
    <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>{Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
  </CardContent></Card>;
}
