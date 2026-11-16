import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { postGRNToStock } from "@/lib/inventory.functions";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ApprovalTrail } from "@/components/approval-trail";
import { ArrowLeft, PackageCheck } from "lucide-react";
import { ExportMenu } from "@/components/export-menu";
import { exportGRNSingle } from "@/lib/exporters/registers";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/procurement/grn/$grnId")({ component: GRNDetail });

function GRNDetail() {
  const { grnId } = Route.useParams();
  const qc = useQueryClient();
  const post = useServerFn(postGRNToStock);
  const [wh, setWh] = useState("");
  const { data: grn } = useQuery({
    queryKey: ["grn", grnId],
    queryFn: async () => (await supabase.from("grns").select("*,purchase_orders(po_no,id,vendors(name))").eq("id", grnId).single()).data as any,
  });
  const { data: lines = [] } = useQuery({
    queryKey: ["grn-lines", grnId],
    queryFn: async () => (await supabase.from("grn_lines").select("*,item_master(name,code)").eq("grn_id", grnId)).data ?? [],
  });
  const { data: whs = [] } = useQuery({
    queryKey: ["wh-mini-grn"],
    queryFn: async () => (await supabase.from("warehouses").select("id,name,code").eq("is_active", true).order("name")).data ?? [],
  });

  const postM = useMutation({
    mutationFn: () => post({ data: { grn_id: grnId, warehouse_id: wh || grn?.warehouse_id } }),
    onSuccess: (r: any) => { toast.success(`Posted ${r.posted} line(s) to stock`); qc.invalidateQueries({ queryKey: ["grn", grnId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <Link to="/procurement/grn" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to GRNs
      </Link>
      <PageHeader
        title={grn?.grn_no ?? "GRN"}
        subtitle={grn?.purchase_orders?.po_no ? `Against PO ${grn.purchase_orders.po_no}` : ""}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <ExportMenu
              onPdf={() => exportGRNSingle(grnId, "pdf")}
              onExcel={() => exportGRNSingle(grnId, "excel")}
            />
            {grn && !grn.posted_to_stock ? (
              <>
                <select className="h-9 border rounded-md bg-background px-2 text-sm" value={wh || grn.warehouse_id || ""} onChange={(e) => setWh(e.target.value)}>
                  <option value="">Select warehouse…</option>
                  {(whs as any[]).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
                <Button onClick={() => postM.mutate()} disabled={postM.isPending || !(wh || grn.warehouse_id)}>
                  <PackageCheck className="h-4 w-4 mr-2" />Post to stock
                </Button>
              </>
            ) : grn?.posted_to_stock ? (
              <Badge variant="outline" className="text-emerald-700 border-emerald-500/30"><PackageCheck className="h-3 w-3 mr-1" />Posted to stock</Badge>
            ) : null}
          </div>
        }
      />

      <div className="grid md:grid-cols-4 gap-3 mb-4">
        <Mini label="Status"><Badge variant="outline" className="capitalize">{grn?.status}</Badge></Mini>
        <Mini label="Received at">{grn?.received_at ? new Date(grn.received_at).toLocaleString("en-IN") : "—"}</Mini>
        <Mini label="Vendor">{grn?.purchase_orders?.vendors?.name ?? "—"}</Mini>
        <Mini label="PO">{grn?.purchase_orders?.po_no && <Link to="/procurement/po/$poId" params={{ poId: grn.purchase_orders.id }} className="text-primary hover:underline">{grn.purchase_orders.po_no}</Link>}</Mini>
      </div>

      <ApprovalTrail entityType="grn" entityId={grnId} />

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr><th className="text-left p-2.5">Item</th><th className="text-right p-2.5">Received</th><th className="text-right p-2.5">Accepted</th><th className="text-right p-2.5">Rate</th><th className="text-left p-2.5">Remarks</th></tr>
            </thead>
            <tbody>
              {(lines as any[]).map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="p-2.5">{l.item_master?.name ?? "—"}</td>
                  <td className="p-2.5 text-right">{Number(l.qty_received)}</td>
                  <td className="p-2.5 text-right">{Number(l.qty_accepted ?? l.qty_received)}</td>
                  <td className="p-2.5 text-right">{l.rate ? `₹${Number(l.rate).toLocaleString("en-IN")}` : "—"}</td>
                  <td className="p-2.5 text-xs text-muted-foreground">{l.remarks ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function Mini({ label, children }: any) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="font-semibold mt-0.5">{children}</div></CardContent></Card>;
}
