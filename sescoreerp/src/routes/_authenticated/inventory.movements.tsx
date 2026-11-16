import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/inventory/movements")({ component: MovementsPage });

function MovementsPage() {
  const [type, setType] = useState<string>("all");
  const [q, setQ] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["stock-movements", type],
    queryFn: async () => {
      let query = supabase
        .from("stock_movements")
        .select("id,qty,movement_type,reference,moved_at,item_id,from_warehouse,to_warehouse,item_master(name,code),from_wh:warehouses!stock_movements_from_warehouse_fkey(name),to_wh:warehouses!stock_movements_to_warehouse_fkey(name)")
        .order("moved_at", { ascending: false })
        .limit(500);
      if (type !== "all") query = query.eq("movement_type", type);
      const { data } = await query;
      return data ?? [];
    },
  });

  const filtered = (data as any[]).filter((r) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return (
      r.item_master?.name?.toLowerCase().includes(t) ||
      r.item_master?.code?.toLowerCase().includes(t) ||
      r.reference?.toLowerCase().includes(t)
    );
  });

  return (
    <div>
      <PageHeader title="Stock Movements" subtitle="Audit trail of every receipt, issue, transfer and return." />
      <div className="flex flex-wrap gap-2 mb-3">
        <Input placeholder="Search item or reference…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="receipt">Receipt</SelectItem>
            <SelectItem value="issue">Issue</SelectItem>
            <SelectItem value="transfer">Transfer</SelectItem>
            <SelectItem value="return">Return</SelectItem>
            <SelectItem value="adjustment">Adjustment</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No movements yet."}
        columns={[
          { key: "item", header: "Item", cell: (r) => (
            <div>
              <div className="font-medium">{r.item_master?.name ?? "—"}</div>
              <div className="text-xs text-muted-foreground font-mono">{r.item_master?.code ?? ""}</div>
            </div>
          )},
          { key: "type", header: "Type", cell: (r) => <Badge variant="outline" className="capitalize">{r.movement_type ?? "—"}</Badge> },
          { key: "qty", header: "Qty", cell: (r) => <span className="font-mono">{Number(r.qty).toFixed(2)}</span> },
          { key: "from", header: "From", cell: (r) => r.from_wh?.name ?? "—", hideOnMobile: true },
          { key: "to", header: "To", cell: (r) => r.to_wh?.name ?? "—", hideOnMobile: true },
          { key: "ref", header: "Reference", cell: (r) => <span className="text-xs">{r.reference ?? "—"}</span>, hideOnMobile: true },
          { key: "when", header: "When", cell: (r) => <span className="text-xs">{format(new Date(r.moved_at), "dd MMM yyyy HH:mm")}</span> },
        ]}
      />
    </div>
  );
}
