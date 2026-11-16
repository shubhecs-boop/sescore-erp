import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { approvePO, createGRN, getThreeWayMatch } from "@/lib/procurement.functions";
import { ApprovalTrail } from "@/components/approval-trail";
import { ArrowLeft, ShieldCheck, PackagePlus, CheckCircle2, AlertCircle } from "lucide-react";
import { ExportMenu } from "@/components/export-menu";
import { exportPOSingle } from "@/lib/exporters/registers";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/procurement/po/$poId")({ component: PODetail });

function PODetail() {
  const { poId } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const approve = useServerFn(approvePO);
  const createGrn = useServerFn(createGRN);
  const match = useServerFn(getThreeWayMatch);

  const [grnOpen, setGrnOpen] = useState(false);
  const [recv, setRecv] = useState<Record<string, { received: number; accepted: number }>>({});

  const { data: po } = useQuery({
    queryKey: ["po", poId],
    queryFn: async () => (await supabase.from("purchase_orders").select("*,vendors(name),projects(name),rfqs(rfq_no)").eq("id", poId).single()).data as any,
  });
  const { data: lines = [] } = useQuery({
    queryKey: ["po-lines", poId],
    queryFn: async () => (await supabase.from("purchase_order_lines").select("*,item_master(name,code)").eq("po_id", poId)).data ?? [],
  });
  const { data: grns = [] } = useQuery({
    queryKey: ["po-grns", poId],
    queryFn: async () => (await supabase.from("grns").select("id,grn_no,received_at,status").eq("po_id", poId).order("received_at", { ascending: false })).data ?? [],
  });
  const { data: matchData } = useQuery({
    queryKey: ["po-match", poId, lines, grns],
    queryFn: () => match({ data: { po_id: poId } }),
  });

  const approveM = useMutation({
    mutationFn: () => approve({ data: { po_id: poId } }),
    onSuccess: () => { toast.success("PO approved"); qc.invalidateQueries({ queryKey: ["po", poId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const submitGrn = useMutation({
    mutationFn: () => {
      const grnLines = (lines as any[])
        .map((l) => {
          const r = recv[l.id] ?? { received: 0, accepted: 0 };
          return r.received > 0 ? { po_line_id: l.id, item_id: l.item_id, qty_received: Number(r.received), qty_accepted: Number(r.accepted ?? r.received), rate: l.rate } : null;
        })
        .filter(Boolean) as any[];
      if (!grnLines.length) throw new Error("Enter received quantity for at least one line");
      return createGrn({ data: { po_id: poId, lines: grnLines } });
    },
    onSuccess: () => {
      toast.success("GRN created"); setGrnOpen(false); setRecv({});
      qc.invalidateQueries({ queryKey: ["po-grns", poId] });
      qc.invalidateQueries({ queryKey: ["po-lines", poId] });
      qc.invalidateQueries({ queryKey: ["po", poId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <Link to="/procurement/po" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to POs
      </Link>
      <PageHeader
        title={po?.po_no ?? "PO"}
        subtitle={po?.vendors?.name ? `Vendor: ${po.vendors.name}` : ""}
        action={
          <div className="flex gap-2">
            <ExportMenu
              onPdf={() => exportPOSingle(poId, "pdf")}
              onExcel={() => exportPOSingle(poId, "excel")}
            />
            {po?.status === "draft" && <Button onClick={() => approveM.mutate()} disabled={approveM.isPending}><ShieldCheck className="h-4 w-4 mr-2" />Approve</Button>}
            {po && ["approved", "sent", "partial"].includes(po.status) && <Button onClick={() => setGrnOpen(true)}><PackagePlus className="h-4 w-4 mr-2" />Receive (GRN)</Button>}
          </div>
        }
      />

      <div className="grid md:grid-cols-4 gap-3 mb-4">
        <MetricCard label="Status"><Badge variant="outline" className="capitalize">{po?.status}</Badge></MetricCard>
        <MetricCard label="Project">{po?.projects?.name ?? "—"}</MetricCard>
        <MetricCard label="Linked RFQ">{po?.rfqs?.rfq_no ?? "—"}</MetricCard>
        <MetricCard label="Grand total">₹{Number(po?.grand_total ?? 0).toLocaleString("en-IN")}</MetricCard>
      </div>

      <Card className="mb-6">
        <CardContent className="p-4">
          <h3 className="text-sm font-semibold mb-3">3-way match</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <ThreeStat label="PO value" v={`₹${Number(matchData?.poTotal ?? 0).toLocaleString("en-IN")}`} />
            <ThreeStat label="GRNs" v={String(matchData?.grnCount ?? 0)} />
            <ThreeStat label="Invoiced" v={`₹${Number(matchData?.invTotal ?? 0).toLocaleString("en-IN")}`} />
            <ThreeStat label="Match" v={
              matchData?.matched
                ? <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-4 w-4" />Matched</span>
                : <span className="inline-flex items-center gap-1 text-amber-600"><AlertCircle className="h-4 w-4" />Qty {matchData?.qtyPct ?? 0}% / Val {matchData?.valPct ?? 0}%</span>
            } />
          </div>
        </CardContent>
      </Card>

      <ApprovalTrail entityType="po" entityId={poId} />

      <h3 className="text-sm font-semibold mb-2">PO lines</h3>
      <Card className="mb-6">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr>
                <th className="text-left p-2.5">Item</th>
                <th className="text-right p-2.5">Qty</th>
                <th className="text-right p-2.5">Rate</th>
                <th className="text-right p-2.5">Amount</th>
                <th className="text-right p-2.5">Received</th>
              </tr>
            </thead>
            <tbody>
              {(lines as any[]).map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="p-2.5">{l.item_master?.name ?? l.description ?? "—"}</td>
                  <td className="p-2.5 text-right">{Number(l.qty)} {l.uom ?? ""}</td>
                  <td className="p-2.5 text-right">₹{Number(l.rate).toLocaleString("en-IN")}</td>
                  <td className="p-2.5 text-right font-medium">₹{Number(l.amount ?? l.qty * l.rate).toLocaleString("en-IN")}</td>
                  <td className="p-2.5 text-right">
                    <span className={Number(l.received_qty) >= Number(l.qty) ? "text-emerald-600 font-medium" : "text-muted-foreground"}>
                      {Number(l.received_qty)}/{Number(l.qty)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <h3 className="text-sm font-semibold mb-2">Goods received</h3>
      <Card>
        <CardContent className="p-0">
          {grns.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6 text-center">No GRNs yet.</p>
          ) : (
            <div className="divide-y">
              {(grns as any[]).map((g) => (
                <Link key={g.id} to="/procurement/grn/$grnId" params={{ grnId: g.id }} className="flex items-center justify-between p-3 hover:bg-muted/30">
                  <div><div className="font-mono text-sm font-medium">{g.grn_no}</div><div className="text-xs text-muted-foreground">{g.received_at ? new Date(g.received_at).toLocaleString("en-IN") : "—"}</div></div>
                  <Badge variant="outline" className="capitalize">{g.status}</Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Drawer open={grnOpen} onOpenChange={setGrnOpen}>
        <DrawerContent size="lg">
          <DrawerHeader><DrawerTitle>Receive material against {po?.po_no}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-2">
            <div className="text-xs text-muted-foreground mb-1 grid grid-cols-12 gap-2 px-1">
              <div className="col-span-6">Item</div><div className="col-span-2 text-right">Pending</div><div className="col-span-2">Received</div><div className="col-span-2">Accepted</div>
            </div>
            {(lines as any[]).map((l) => {
              const pending = Math.max(0, Number(l.qty) - Number(l.received_qty));
              return (
                <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6 text-sm">{l.item_master?.name ?? l.description}</div>
                  <div className="col-span-2 text-right text-sm font-mono">{pending}</div>
                  <Input className="col-span-2" type="number" max={pending} value={recv[l.id]?.received ?? ""} onChange={(e) => {
                    const v = Number(e.target.value);
                    setRecv({ ...recv, [l.id]: { received: v, accepted: recv[l.id]?.accepted ?? v } });
                  }} />
                  <Input className="col-span-2" type="number" value={recv[l.id]?.accepted ?? ""} onChange={(e) => setRecv({ ...recv, [l.id]: { received: recv[l.id]?.received ?? 0, accepted: Number(e.target.value) } })} />
                </div>
              );
            })}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setGrnOpen(false)}>Cancel</Button>
            <Button onClick={() => submitGrn.mutate()} disabled={submitGrn.isPending}>{submitGrn.isPending ? "Saving…" : "Create GRN"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function MetricCard({ label, children }: any) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-0.5 font-semibold">{children}</div></CardContent></Card>;
}
function ThreeStat({ label, v }: any) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-semibold mt-0.5">{v}</div></div>;
}
