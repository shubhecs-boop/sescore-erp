import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ShoppingCart } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inventory/reorder")({ component: ReorderPage });

function ReorderPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["reorder-list"],
    queryFn: async () => {
      const { data } = await supabase
        .from("inventory_items")
        .select("id,name,item_code,uom,current_stock,min_stock,rate,category")
        .gt("min_stock", 0);
      return (data ?? []).filter((r: any) => Number(r.current_stock ?? 0) <= Number(r.min_stock ?? 0));
    },
  });

  const totalGap = (data as any[]).reduce((s, r) => {
    const gap = Math.max(0, Number(r.min_stock) - Number(r.current_stock ?? 0));
    return s + gap * Number(r.rate ?? 0);
  }, 0);

  return (
    <div>
      <PageHeader
        title="Reorder Suggestions"
        subtitle="Items at or below minimum stock level. Raise indents to replenish."
        action={
          <Link to="/procurement/indents">
            <Button><ShoppingCart className="h-4 w-4 mr-2" />Create indent</Button>
          </Link>
        }
      />
      <div className="grid sm:grid-cols-3 gap-3 mb-4">
        <Stat label="Items needing reorder" value={data.length} accent />
        <Stat label="Total reorder value" value={`₹${(totalGap / 100000).toFixed(1)}L`} />
        <Stat label="Critical (zero stock)" value={(data as any[]).filter((r) => Number(r.current_stock ?? 0) === 0).length} />
      </div>
      <ResponsiveTable
        rows={data as any[]}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "All items are above minimum."}
        columns={[
          { key: "name", header: "Item", cell: (r) => (
            <Link to="/inventory/items/$itemId" params={{ itemId: r.id }} className="hover:underline">
              <div className="font-medium">{r.name}</div>
              <div className="text-xs text-muted-foreground font-mono">{r.item_code ?? ""}</div>
            </Link>
          )},
          { key: "cat", header: "Category", cell: (r) => r.category ?? "—", hideOnMobile: true },
          { key: "stock", header: "Current", cell: (r) => <span className="font-mono">{Number(r.current_stock ?? 0)} {r.uom ?? ""}</span> },
          { key: "min", header: "Min", cell: (r) => <span className="font-mono text-muted-foreground">{Number(r.min_stock)}</span> },
          { key: "gap", header: "To order", cell: (r) => {
            const gap = Math.max(0, Number(r.min_stock) - Number(r.current_stock ?? 0));
            return <Badge variant="outline" className="text-amber-700 border-amber-500/30 font-mono">{gap.toFixed(0)}</Badge>;
          }},
          { key: "rate", header: "Rate", cell: (r) => <span className="font-mono text-xs">₹{Number(r.rate ?? 0).toFixed(2)}</span>, hideOnMobile: true },
          { key: "status", header: "", cell: (r) => Number(r.current_stock ?? 0) === 0
              ? <Badge variant="destructive" className="text-xs"><AlertTriangle className="h-3 w-3 mr-1" />Out</Badge>
              : <Badge variant="outline" className="text-xs text-amber-700 border-amber-500/30">Low</Badge>
          },
        ]}
      />
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: any; accent?: boolean }) {
  return (
    <div className={`rounded-lg border bg-card p-4 ${accent ? "border-primary/30 bg-primary/5" : ""}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}
