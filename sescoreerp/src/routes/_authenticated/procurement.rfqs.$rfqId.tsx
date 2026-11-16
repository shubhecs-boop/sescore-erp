import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { recordRFQResponse, convertRFQToPO } from "@/lib/procurement.functions";
import { ArrowLeft, Plus, Trophy } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/procurement/rfqs/$rfqId")({ component: RFQDetail });

function RFQDetail() {
  const { rfqId } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const record = useServerFn(recordRFQResponse);
  const convert = useServerFn(convertRFQToPO);

  const [open, setOpen] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [rate, setRate] = useState<number>(0);
  const [days, setDays] = useState<number>(7);
  const [terms, setTerms] = useState("");
  const [rankBy, setRankBy] = useState<"cost" | "delivery" | "combined">("combined");

  const { data: rfq } = useQuery({
    queryKey: ["rfq", rfqId],
    queryFn: async () => (await supabase.from("rfqs").select("*,projects(name),purchase_indents(indent_no)").eq("id", rfqId).single()).data as any,
  });
  const { data: lines = [] } = useQuery({
    queryKey: ["rfq-lines", rfqId],
    queryFn: async () => (await supabase.from("rfq_lines").select("*").eq("rfq_id", rfqId)).data ?? [],
  });
  const { data: responses = [] } = useQuery({
    queryKey: ["rfq-responses", rfqId],
    queryFn: async () => (await supabase.from("rfq_responses").select("*,vendors(name,rating)").eq("rfq_id", rfqId)).data ?? [],
  });
  const { data: vendors = [] } = useQuery({
    queryKey: ["vendors-mini"],
    queryFn: async () => (await supabase.from("vendors").select("id,name").order("name")).data ?? [],
  });

  const totalQty = useMemo(() => (lines as any[]).reduce((s, l) => s + Number(l.qty), 0), [lines]);

  const ranked = useMemo(() => {
    const rows = (responses as any[])
      .filter((r) => r.rate != null)
      .map((r) => ({ ...r, total: Number(r.rate) * totalQty, days: Number(r.delivery_days ?? 9999) }));
    if (rows.length === 0) return [];
    const minCost = Math.min(...rows.map((r) => r.total));
    const maxCost = Math.max(...rows.map((r) => r.total));
    const minDays = Math.min(...rows.map((r) => r.days));
    const maxDays = Math.max(...rows.map((r) => r.days));
    const norm = (v: number, lo: number, hi: number) => (hi === lo ? 0 : (v - lo) / (hi - lo));
    const scored = rows.map((r) => {
      const costScore = norm(r.total, minCost, maxCost); // 0 = best
      const delScore = norm(r.days, minDays, maxDays);
      const combined = 0.7 * costScore + 0.3 * delScore;
      return { ...r, costScore, delScore, combined };
    });
    const key = rankBy === "cost" ? "total" : rankBy === "delivery" ? "days" : "combined";
    return scored.sort((a, b) => (a as any)[key] - (b as any)[key]);
  }, [responses, totalQty, rankBy]);

  const submitResp = useMutation({
    mutationFn: () => record({ data: { rfq_id: rfqId, vendor_id: vendorId, rate, delivery_days: days, payment_terms: terms } }),
    onSuccess: () => {
      toast.success("Response captured");
      setOpen(false); setVendorId(""); setRate(0); setDays(7); setTerms("");
      qc.invalidateQueries({ queryKey: ["rfq-responses", rfqId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const award = useMutation({
    mutationFn: (vendor_id: string) => convert({ data: { rfq_id: rfqId, vendor_id } }),
    onSuccess: (po: any) => {
      toast.success(`PO ${po.po_no} created`);
      nav({ to: "/procurement/po/$poId", params: { poId: po.id } });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <Link to="/procurement/rfqs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to RFQs
      </Link>
      <PageHeader
        title={rfq?.rfq_no ?? "RFQ"}
        subtitle={rfq?.purchase_indents?.indent_no ? `From ${rfq.purchase_indents.indent_no}` : ""}
        action={rfq?.status === "open" && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />Add response</Button>}
      />

      <Card className="mb-4">
        <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <Stat label="Status"><Badge variant="outline" className="capitalize">{rfq?.status}</Badge></Stat>
          <Stat label="Due">{rfq?.due_at ? new Date(rfq.due_at).toLocaleDateString("en-IN") : "—"}</Stat>
          <Stat label="Lines">{lines.length}</Stat>
          <Stat label="Total qty">{totalQty}</Stat>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold">Comparative statement</h3>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Rank by</span>
          <Select value={rankBy} onValueChange={(v) => setRankBy(v as any)}>
            <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="combined">Combined (70/30)</SelectItem>
              <SelectItem value="cost">Total cost</SelectItem>
              <SelectItem value="delivery">Delivery time</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <Card className="mb-6">
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr>
                <th className="text-left p-2.5">Rank</th>
                <th className="text-left p-2.5">Vendor</th>
                <th className="text-right p-2.5">Rate</th>
                <th className="text-right p-2.5">Total</th>
                <th className="text-center p-2.5">Delivery</th>
                <th className="text-right p-2.5">Score</th>
                <th className="text-left p-2.5">Terms</th>
                <th className="p-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {ranked.length === 0 && <tr><td colSpan={8} className="text-center py-6 text-muted-foreground">No responses captured yet.</td></tr>}
              {ranked.map((r: any, i) => (
                <tr key={r.id} className={`border-t ${i === 0 ? "bg-emerald-500/5" : ""}`}>
                  <td className="p-2.5">{i === 0 ? <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30"><Trophy className="h-3 w-3 mr-1" />L1</Badge> : `L${i + 1}`}</td>
                  <td className="p-2.5 font-medium">{r.vendors?.name ?? "—"}</td>
                  <td className="p-2.5 text-right">₹{Number(r.rate).toLocaleString("en-IN")}</td>
                  <td className="p-2.5 text-right font-semibold">₹{Number(r.total).toLocaleString("en-IN")}</td>
                  <td className="p-2.5 text-center">{r.delivery_days ?? "—"} d</td>
                  <td className="p-2.5 text-right text-xs text-muted-foreground">{rankBy === "cost" ? `₹${Number(r.total).toLocaleString("en-IN")}` : rankBy === "delivery" ? `${r.delivery_days ?? "—"} d` : (r.combined as number).toFixed(2)}</td>
                  <td className="p-2.5 text-xs text-muted-foreground">{r.payment_terms ?? "—"}</td>
                  <td className="p-2.5">
                    {rfq?.status === "open" && (
                      <Button size="sm" variant={i === 0 ? "default" : "outline"} onClick={() => award.mutate(r.vendor_id)} disabled={award.isPending}>
                        {i === 0 ? "Award & create PO" : "Convert to PO"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <h3 className="text-sm font-semibold mb-2">RFQ lines</h3>
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase"><tr><th className="text-left p-2.5">Description</th><th className="text-right p-2.5">Qty</th><th className="text-left p-2.5">UOM</th></tr></thead>
            <tbody>
              {(lines as any[]).map((l) => (
                <tr key={l.id} className="border-t"><td className="p-2.5">{l.description ?? "—"}</td><td className="p-2.5 text-right">{Number(l.qty)}</td><td className="p-2.5">{l.uom ?? "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Capture vendor response</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="space-y-1.5">
              <Label>Vendor</Label>
              <Select value={vendorId} onValueChange={setVendorId}>
                <SelectTrigger><SelectValue placeholder="Select vendor…" /></SelectTrigger>
                <SelectContent>{(vendors as any[]).map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Unit rate (₹)</Label><Input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></div>
              <div className="space-y-1.5"><Label>Delivery (days)</Label><Input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} /></div>
            </div>
            <div className="space-y-1.5"><Label>Payment terms</Label><Input value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="30 days credit, advance, etc." /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => submitResp.mutate()} disabled={!vendorId || !rate || submitResp.isPending}>{submitResp.isPending ? "Saving…" : "Save"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ label, children }: any) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="mt-0.5">{children}</div></div>;
}
