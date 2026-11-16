import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";

export const Route = createFileRoute("/_authenticated/procurement/rfqs")({ component: RFQsPage });

function RFQsPage() {
  const { data: rfqs = [], isLoading } = useQuery({
    queryKey: ["rfqs"],
    queryFn: async () => {
      const { data } = await supabase.from("rfqs")
        .select("id,rfq_no,status,due_at,created_at,project_id,projects(name),purchase_indents(indent_no)")
        .order("created_at", { ascending: false });
      return (data ?? []) as any[];
    },
  });

  return (
    <div>
      <PageHeader title="RFQs" subtitle="Vendor quotations and comparative analysis." />
      <ResponsiveTable
        rows={rfqs}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No RFQs yet. Float one from a Purchase Indent."}
        columns={[
          { key: "rfq_no", header: "RFQ #", cell: (r) => (
            <Link to="/procurement/rfqs/$rfqId" params={{ rfqId: r.id }} className="font-mono font-medium text-primary hover:underline">{r.rfq_no}</Link>
          )},
          { key: "indent", header: "Indent", cell: (r) => r.purchase_indents?.indent_no ?? "—" },
          { key: "project", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
          { key: "due", header: "Due", cell: (r) => r.due_at ? new Date(r.due_at).toLocaleDateString("en-IN") : "—" },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status ?? "open"}</Badge> },
        ]}
      />
    </div>
  );
}
