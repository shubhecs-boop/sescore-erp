import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { ScanBarcode, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/inventory/serials")({ component: SerialsPage });

function SerialsPage() {
  const [q, setQ] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["serials-all"],
    queryFn: async () =>
      (await supabase
        .from("item_serials")
        .select("id,serial_no,mac_address,status,warranty_expires,created_at,item_master(name,code),warehouses(name,code),projects(name)")
        .order("created_at", { ascending: false })
        .limit(500)).data ?? [],
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows as any[];
    return (rows as any[]).filter((r) =>
      [r.serial_no, r.mac_address, r.item_master?.name, r.item_master?.code, r.warehouses?.name, r.projects?.name]
        .some((x) => x?.toString().toLowerCase().includes(s))
    );
  }, [rows, q]);

  return (
    <div>
      <PageHeader title="Serials & MAC tracking" subtitle="Find any camera, NVR, switch by serial or MAC across warehouses and projects." />

      <div className="relative max-w-md mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search serial, MAC, item, warehouse, project…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No serials found."}
        columns={[
          { key: "serial", header: "Serial", cell: (r) => <span className="font-mono text-xs"><ScanBarcode className="h-3 w-3 inline mr-1" />{r.serial_no}</span> },
          { key: "mac", header: "MAC", cell: (r) => <span className="font-mono text-xs">{r.mac_address ?? "—"}</span>, hideOnMobile: true },
          { key: "item", header: "Item", cell: (r) => <div><div className="font-medium">{r.item_master?.name ?? "—"}</div><div className="text-xs text-muted-foreground">{r.item_master?.code ?? ""}</div></div> },
          { key: "wh", header: "Warehouse", cell: (r) => r.warehouses?.name ?? "—", hideOnMobile: true },
          { key: "project", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "warranty", header: "Warranty", cell: (r) => r.warranty_expires ? new Date(r.warranty_expires).toLocaleDateString("en-IN") : "—", hideOnMobile: true },
        ]}
      />
    </div>
  );
}
