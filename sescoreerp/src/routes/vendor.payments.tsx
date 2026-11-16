import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/vendor/payments")({ component: VendorPayments });

interface Pay { id: string; amount: number; paid_on: string | null; reference: string | null; notes: string | null; po_id: string | null; created_at: string }
interface PoMap { id: string; po_no: string | null }
interface Invoice { id: string; invoice_no: string; total_amount: number; status: string; due_date: string | null; po_id: string | null }

function VendorPayments() {
  const [pays, setPays] = useState<Pay[]>([]);
  const [pos, setPos] = useState<Record<string, PoMap>>({});
  const [outstanding, setOutstanding] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) { setLoading(false); return; }
      const { data: vu } = await supabase
        .from("vendor_users").select("vendor_id").eq("user_id", session.user.id).maybeSingle();
      if (!vu) { setLoading(false); return; }
      const [p, po, inv] = await Promise.all([
        supabase.from("vendor_payments")
          .select("id, amount, paid_on, reference, notes, po_id, created_at")
          .eq("vendor_id", vu.vendor_id)
          .order("paid_on", { ascending: false, nullsFirst: false }),
        supabase.from("purchase_orders").select("id, po_no").eq("vendor_id", vu.vendor_id),
        supabase.from("vendor_invoices")
          .select("id, invoice_no, total_amount, status, due_date, po_id")
          .eq("vendor_id", vu.vendor_id)
          .neq("status", "paid"),
      ]);
      setPays((p.data ?? []) as Pay[]);
      const m: Record<string, PoMap> = {};
      ((po.data ?? []) as PoMap[]).forEach((x) => { m[x.id] = x; });
      setPos(m);
      setOutstanding((inv.data ?? []) as Invoice[]);
      setLoading(false);
    })();
  }, []);


  if (loading) return <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  const totalOut = outstanding.reduce((s, i) => s + Number(i.total_amount ?? 0), 0);
  const totalPaid = pays.reduce((s, p) => s + Number(p.amount ?? 0), 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Payments</h1>
        <p className="text-sm text-muted-foreground">Track payments received from the buyer and outstanding invoices.</p>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Total received</p>
          <p className="text-2xl font-bold mt-2">₹{totalPaid.toLocaleString("en-IN")}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Outstanding</p>
          <p className="text-2xl font-bold mt-2">₹{totalOut.toLocaleString("en-IN")}</p>
          <p className="text-xs text-muted-foreground mt-1">{outstanding.length} invoice(s)</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Payments logged</p>
          <p className="text-2xl font-bold mt-2">{pays.length}</p>
        </CardContent></Card>
      </div>

      <Card><CardContent className="p-0 overflow-x-auto">
        <p className="px-4 py-3 font-semibold text-sm border-b">Payment history</p>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase">
            <tr>
              <th className="text-left p-2">Paid on</th>
              <th className="text-left p-2">PO</th>
              <th className="text-right p-2">Amount</th>
              <th className="text-left p-2">Reference</th>
              <th className="text-left p-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {pays.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-2">{p.paid_on ? new Date(p.paid_on).toLocaleDateString() : new Date(p.created_at).toLocaleDateString()}</td>
                <td className="p-2">{p.po_id ? (pos[p.po_id]?.po_no ?? "—") : "—"}</td>
                <td className="p-2 text-right">₹{Number(p.amount).toLocaleString("en-IN")}</td>
                <td className="p-2">{p.reference ?? "—"}</td>
                <td className="p-2 text-muted-foreground">{p.notes ?? ""}</td>
              </tr>
            ))}
            {pays.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No payments recorded yet.</td></tr>}
          </tbody>
        </table>
      </CardContent></Card>

      <Card><CardContent className="p-0 overflow-x-auto">
        <p className="px-4 py-3 font-semibold text-sm border-b">Outstanding invoices</p>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase">
            <tr>
              <th className="text-left p-2">Invoice</th>
              <th className="text-left p-2">Status</th>
              <th className="text-left p-2">Due</th>
              <th className="text-right p-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {outstanding.map((i) => (
              <tr key={i.id} className="border-t">
                <td className="p-2 font-medium">{i.invoice_no}</td>
                <td className="p-2"><Badge variant="outline">{i.status}</Badge></td>
                <td className="p-2">{i.due_date ? new Date(i.due_date).toLocaleDateString() : "—"}</td>
                <td className="p-2 text-right">₹{Number(i.total_amount).toLocaleString("en-IN")}</td>
              </tr>
            ))}
            {outstanding.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">All clear — nothing outstanding.</td></tr>}
          </tbody>
        </table>
      </CardContent></Card>
    </div>
  );
}
