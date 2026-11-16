import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { ExportMenu } from "@/components/export-menu";
import { exportGRNRegister } from "@/lib/exporters/registers";

export const Route = createFileRoute("/_authenticated/procurement/grn")({ component: GRNListPage });

function GRNListPage() {
  const { data: grns = [], isLoading } = useQuery({
    queryKey: ["grns"],
    queryFn: async () => (await supabase.from("grns")
      .select("id,grn_no,received_at,status,po_id,purchase_orders(po_no,vendors(name))")
      .order("received_at", { ascending: false })).data ?? [],
  });

  return (
    <div>
      <PageHeader
        title="Goods Receipt Notes"
        subtitle="All material received against POs."
        action={
          <ExportMenu
            disabled={!grns.length}
            onPdf={() => exportGRNRegister(grns as any[], "pdf")}
            onExcel={() => exportGRNRegister(grns as any[], "excel")}
          />
        }
      />
      <ResponsiveTable
        rows={grns as any[]}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No GRNs yet."}
        columns={[
          { key: "grn_no", header: "GRN #", cell: (r) => (
            <Link to="/procurement/grn/$grnId" params={{ grnId: r.id }} className="font-mono font-medium text-primary hover:underline">{r.grn_no}</Link>
          )},
          { key: "po", header: "PO", cell: (r) => r.purchase_orders?.po_no ?? "—" },
          { key: "vendor", header: "Vendor", cell: (r) => r.purchase_orders?.vendors?.name ?? "—", hideOnMobile: true },
          { key: "received", header: "Received", cell: (r) => r.received_at ? new Date(r.received_at).toLocaleString("en-IN") : "—" },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
        ]}
      />
    </div>
  );
}
