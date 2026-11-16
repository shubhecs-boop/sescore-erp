import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, FileText, ClipboardCheck, Receipt, Wallet } from "lucide-react";

export const Route = createFileRoute("/vendor/")({
  component: VendorDashboard,
});

function VendorDashboard() {
  const [stats, setStats] = useState<{ rfqs: number; pos: number; pos_pending_ack: number; invoices: number; payments_due: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) { setStats({ rfqs: 0, pos: 0, pos_pending_ack: 0, invoices: 0, payments_due: 0 }); return; }
      const { data: vu } = await supabase
        .from("vendor_users").select("vendor_id").eq("user_id", session.user.id).maybeSingle();
      if (!vu) { setStats({ rfqs: 0, pos: 0, pos_pending_ack: 0, invoices: 0, payments_due: 0 }); return; }
      const vid = vu.vendor_id;
      const [r, p, pa, i, pm] = await Promise.all([
        supabase.from("rfq_responses").select("id", { count: "exact", head: true }).eq("vendor_id", vid),
        supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("vendor_id", vid),
        supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("vendor_id", vid).is("po_acknowledged_at", null),
        supabase.from("vendor_invoices").select("id", { count: "exact", head: true }).eq("vendor_id", vid),
        supabase.from("vendor_invoices").select("total_amount").eq("vendor_id", vid).neq("status", "paid"),
      ]);
      const due = ((pm.data ?? []) as { total_amount: number }[]).reduce((s, x) => s + Number(x.total_amount ?? 0), 0);
      setStats({
        rfqs: r.count ?? 0,
        pos: p.count ?? 0,
        pos_pending_ack: pa.count ?? 0,
        invoices: i.count ?? 0,
        payments_due: due,
      });
    })();
  }, []);


  if (!stats) return <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  const cards = [
    { label: "Open RFQs", value: stats.rfqs, icon: FileText },
    { label: "Purchase orders", value: stats.pos, icon: ClipboardCheck, sub: `${stats.pos_pending_ack} pending ack` },
    { label: "Invoices submitted", value: stats.invoices, icon: Receipt },
    { label: "Outstanding (₹)", value: stats.payments_due.toLocaleString("en-IN", { maximumFractionDigits: 2 }), icon: Wallet },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Welcome</h1>
        <p className="text-sm text-muted-foreground">Submit quotes, acknowledge POs and upload invoices.</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}><CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</p>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="text-2xl font-bold mt-2">{c.value}</p>
              {c.sub && <p className="text-xs text-muted-foreground mt-1">{c.sub}</p>}
            </CardContent></Card>
          );
        })}
      </div>
    </div>
  );
}
