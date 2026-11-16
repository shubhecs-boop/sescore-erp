import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { Loader2, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/vendor/pos")({ component: VendorPos });

interface PO {
  id: string; po_no: string | null; status: string; po_date: string | null; delivery_date: string | null;
  grand_total: number | null; total_amount: number | null; notes: string | null;
  po_acknowledged_at: string | null; po_acknowledged_by: string | null;
}

function VendorPos() {
  const [pos, setPos] = useState<PO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setLoading(false); return; }
    const { data: vu } = await supabase
      .from("vendor_users").select("vendor_id").eq("user_id", session.user.id).maybeSingle();
    if (!vu) { setPos([]); setLoading(false); return; }
    const { data } = await supabase
      .from("purchase_orders")
      .select("id, po_no, status, po_date, delivery_date, grand_total, total_amount, notes, po_acknowledged_at, po_acknowledged_by")
      .eq("vendor_id", vu.vendor_id)
      .order("po_date", { ascending: false });
    setPos((data ?? []) as PO[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);


  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Purchase Orders</h1>
        <p className="text-sm text-muted-foreground">Acknowledge each PO to confirm acceptance and delivery commitment.</p>
      </div>
      {loading ? <Spinner /> : (
        <div className="grid gap-3">
          {pos.map((p) => (
            <Card key={p.id}><CardContent className="p-4">
              <div className="flex flex-wrap items-start gap-3 justify-between">
                <div>
                  <p className="font-semibold">{p.po_no ?? "(no number)"}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.po_date ? `Issued ${new Date(p.po_date).toLocaleDateString()}` : ""}
                    {p.delivery_date ? ` · Deliver by ${new Date(p.delivery_date).toLocaleDateString()}` : ""}
                  </p>
                  <p className="text-sm mt-1">Total: ₹{Number(p.grand_total ?? p.total_amount ?? 0).toLocaleString("en-IN")}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant="secondary">{p.status}</Badge>
                  {p.po_acknowledged_at
                    ? <Badge>Acknowledged · {new Date(p.po_acknowledged_at).toLocaleDateString()}</Badge>
                    : <Badge variant="outline">Awaiting acknowledgement</Badge>}
                </div>
              </div>
              {!p.po_acknowledged_at && (
                <div className="flex justify-end mt-3"><AckDrawer po={p} onSaved={load} /></div>
              )}
            </CardContent></Card>
          ))}
          {pos.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No purchase orders yet.</CardContent></Card>}
        </div>
      )}
    </div>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }

function AckDrawer({ po, onSaved }: { po: PO; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button size="sm"><ClipboardCheck className="h-4 w-4 mr-1" /> Acknowledge PO</Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Acknowledge {po.po_no}</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const { error } = await supabase.rpc("acknowledge_po", { _po_id: po.id, _note: note || undefined });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("PO acknowledged"); setOpen(false); onSaved(); }
        }}>
          <p className="text-sm text-muted-foreground">Confirm you have received and accepted this PO. Add an optional remark for the buyer.</p>
          <Textarea rows={3} placeholder="Optional acknowledgement note" value={note} onChange={(e) => setNote(e.target.value)} />
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm acknowledgement"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
