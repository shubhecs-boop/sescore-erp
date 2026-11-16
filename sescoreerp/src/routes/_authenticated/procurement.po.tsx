import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { ExportMenu } from "@/components/export-menu";
import { exportPORegister } from "@/lib/exporters/registers";

export const Route = createFileRoute("/_authenticated/procurement/po")({ component: POListPage });

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  approved: "bg-sky-500/15 text-sky-700 border-sky-500/30",
  sent: "bg-blue-500/15 text-blue-700 border-blue-500/30",
  partial: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  received: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  closed: "bg-muted text-muted-foreground",
  cancelled: "bg-red-500/15 text-red-700 border-red-500/30",
};

function POListPage() {
  const { data: pos = [], isLoading } = useQuery({
    queryKey: ["pos"],
    queryFn: async () => (await supabase.from("purchase_orders")
      .select("id,po_no,po_date,status,grand_total,delivery_date,vendor_id,vendors(name),projects(name)")
      .order("created_at", { ascending: false })).data ?? [],
  });

  return (
    <div>
      <PageHeader
        title="Purchase Orders"
        subtitle="Approve, dispatch, and receive material against POs."
        action={
          <ExportMenu
            disabled={!pos.length}
            onPdf={() => exportPORegister(pos as any[], "pdf")}
            onExcel={() => exportPORegister(pos as any[], "excel")}
          />
        }
      />
      <ResponsiveTable
        rows={pos as any[]}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No POs yet."}
        columns={[
          { key: "po_no", header: "PO #", cell: (r) => (
            <Link to="/procurement/po/$poId" params={{ poId: r.id }} className="font-mono font-medium text-primary hover:underline">{r.po_no}</Link>
          )},
          { key: "vendor", header: "Vendor", cell: (r) => r.vendors?.name ?? "—" },
          { key: "project", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
          { key: "date", header: "Date", cell: (r) => r.po_date ?? "—", hideOnMobile: true },
          { key: "value", header: "Value", cell: (r) => `₹${Number(r.grand_total ?? 0).toLocaleString("en-IN")}` },
          { key: "status", header: "Status", cell: (r) => <Badge className={`capitalize ${STATUS_COLORS[r.status] ?? ""}`}>{r.status}</Badge> },
        ]}
      />
    </div>
  );
}
