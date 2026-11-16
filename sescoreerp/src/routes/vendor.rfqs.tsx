import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/vendor/rfqs")({ component: VendorRfqs });

interface Rfq { id: string; rfq_no: string; status: string; due_at: string | null; notes: string | null; created_at: string }
interface MyResponse { id: string; rfq_id: string; rate: number | null; delivery_days: number | null; payment_terms: string | null; notes: string | null }

function VendorRfqs() {
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [mine, setMine] = useState<Record<string, MyResponse>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setLoading(false); return; }
    const { data: vu } = await supabase
      .from("vendor_users").select("vendor_id").eq("user_id", session.user.id).maybeSingle();
    if (!vu) { setRfqs([]); setMine({}); setLoading(false); return; }
    // Scope: only RFQs this vendor was invited to (has a rfq_responses row, even if empty).
    const { data: responses } = await supabase
      .from("rfq_responses")
      .select("id, rfq_id, rate, delivery_days, payment_terms, notes")
      .eq("vendor_id", vu.vendor_id);
    const myResponses = (responses ?? []) as MyResponse[];
    const rfqIds = [...new Set(myResponses.map((r) => r.rfq_id))];
    if (rfqIds.length === 0) {
      setRfqs([]); setMine({}); setLoading(false); return;
    }
    const { data: r } = await supabase.from("rfqs")
      .select("id, rfq_no, status, due_at, notes, created_at")
      .in("id", rfqIds)
      .order("created_at", { ascending: false });
    setRfqs((r ?? []) as Rfq[]);
    const map: Record<string, MyResponse> = {};
    myResponses.forEach((x) => { map[x.rfq_id] = x; });
    setMine(map);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);


  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Requests for Quotation</h1>
        <p className="text-sm text-muted-foreground">Submit your best offer. You can revise until the buyer awards.</p>
      </div>
      {loading ? <Spinner /> : (
        <div className="grid gap-3">
          {rfqs.map((r) => {
            const my = mine[r.id];
            const overdue = r.due_at && new Date(r.due_at) < new Date();
            return (
              <Card key={r.id}><CardContent className="p-4">
                <div className="flex flex-wrap items-start gap-3 justify-between">
                  <div>
                    <p className="font-semibold">{r.rfq_no}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.due_at ? `Due ${new Date(r.due_at).toLocaleString()}` : "No deadline"}
                    </p>
                    {r.notes && <p className="text-sm mt-2 max-w-xl">{r.notes}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={overdue ? "destructive" : "secondary"}>{r.status}</Badge>
                    {my ? <Badge>Submitted</Badge> : <Badge variant="outline">Awaiting your quote</Badge>}
                  </div>
                </div>
                <div className="flex justify-end mt-3">
                  <QuoteDrawer rfq={r} existing={my} onSaved={load} />
                </div>
              </CardContent></Card>
            );
          })}
          {rfqs.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No open RFQs.</CardContent></Card>}
        </div>
      )}
    </div>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }

function QuoteDrawer({ rfq, existing, onSaved }: { rfq: Rfq; existing?: MyResponse; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    rate: existing?.rate?.toString() ?? "",
    delivery_days: existing?.delivery_days?.toString() ?? "",
    payment_terms: existing?.payment_terms ?? "",
    notes: existing?.notes ?? "",
  });
  useEffect(() => {
    setF({
      rate: existing?.rate?.toString() ?? "",
      delivery_days: existing?.delivery_days?.toString() ?? "",
      payment_terms: existing?.payment_terms ?? "",
      notes: existing?.notes ?? "",
    });
  }, [existing?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data: { session } } = await supabase.auth.getSession();
    const { data: vu } = await supabase.from("vendor_users").select("vendor_id").eq("user_id", session!.user.id).maybeSingle();
    if (!vu) { toast.error("Vendor link missing"); setBusy(false); return; }
    const payload = {
      rfq_id: rfq.id,
      vendor_id: vu.vendor_id,
      rate: f.rate ? Number(f.rate) : null,
      delivery_days: f.delivery_days ? Number(f.delivery_days) : null,
      payment_terms: f.payment_terms || null,
      notes: f.notes || null,
    };
    const res = existing
      ? await supabase.from("rfq_responses").update(payload).eq("id", existing.id)
      : await supabase.from("rfq_responses").insert(payload);
    setBusy(false);
    if (res.error) toast.error(res.error.message);
    else { toast.success(existing ? "Quote updated" : "Quote submitted"); setOpen(false); onSaved(); }
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button size="sm" variant={existing ? "outline" : "default"}>
          <Send className="h-4 w-4 mr-1" /> {existing ? "Revise quote" : "Submit quote"}
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Quote for {rfq.rfq_no}</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={submit}>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Rate (₹)</Label><Input type="number" step="0.01" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>
            <div><Label>Delivery (days)</Label><Input type="number" value={f.delivery_days} onChange={(e) => setF({ ...f, delivery_days: e.target.value })} /></div>
          </div>
          <div><Label>Payment terms</Label><Input placeholder="e.g. 30 days from invoice" value={f.payment_terms} onChange={(e) => setF({ ...f, payment_terms: e.target.value })} /></div>
          <div><Label>Notes</Label><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
