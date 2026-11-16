import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/finance/aging")({ component: AgingPage });

const buckets = [
  { label: "Current", min: -1e9, max: 0 },
  { label: "1–30", min: 1, max: 30 },
  { label: "31–60", min: 31, max: 60 },
  { label: "61–90", min: 61, max: 90 },
  { label: "90+", min: 91, max: 1e9 },
];
const fmt = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function bucketOf(daysOverdue: number) { return buckets.find((b) => daysOverdue >= b.min && daysOverdue <= b.max)?.label ?? "Current"; }

function AgingPage() {
  const [ar, setAr] = useState<any[]>([]);
  const [ap, setAp] = useState<any[]>([]);
  const [bp, setBp] = useState<any[]>([]);
  useEffect(() => {
    (async () => {
      const [{ data: arData }, { data: apData }, { data: bpData }] = await Promise.all([
        supabase.from("gst_invoices").select("id, invoice_no, invoice_date, due_date, total, paid_amount, clients(name)").neq("status", "paid"),
        supabase.from("vendor_invoices").select("id, invoice_no, invoice_date, due_date, total_amount, status, vendors(name)").neq("status", "paid"),
        supabase.from("bill_payments").select("bill_id, amount"),
      ]);
      setAr(arData ?? []); setAp(apData ?? []); setBp(bpData ?? []);
    })();
  }, []);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const arRows = useMemo(() => ar.map((r) => {
    const due = r.due_date ? new Date(r.due_date) : new Date(r.invoice_date);
    const days = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    const outstanding = Number(r.total ?? 0) - Number(r.paid_amount ?? 0);
    return { ...r, party: r.clients?.name ?? "—", outstanding, days, bucket: bucketOf(days) };
  }).filter((r) => r.outstanding > 0.5), [ar]);

  const apRows = useMemo(() => {
    const paidByBill: Record<string, number> = {};
    bp.forEach((p) => { paidByBill[p.bill_id] = (paidByBill[p.bill_id] ?? 0) + Number(p.amount); });
    return ap.map((r) => {
      const due = r.due_date ? new Date(r.due_date) : new Date(r.invoice_date);
      const days = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
      const outstanding = Number(r.total_amount ?? 0) - (paidByBill[r.id] ?? 0);
      return { ...r, party: r.vendors?.name ?? "—", outstanding, days, bucket: bucketOf(days) };
    }).filter((r) => r.outstanding > 0.5);
  }, [ap, bp]);

  return (
    <ListPageShell title="AR / AP Aging" subtitle="Outstanding receivables and payables by aging bucket.">
      <Tabs defaultValue="ar">
        <TabsList><TabsTrigger value="ar">Receivables ({arRows.length})</TabsTrigger><TabsTrigger value="ap">Payables ({apRows.length})</TabsTrigger></TabsList>
        <TabsContent value="ar" className="mt-4"><AgingTable rows={arRows} partyLabel="Customer" /></TabsContent>
        <TabsContent value="ap" className="mt-4"><AgingTable rows={apRows} partyLabel="Vendor" /></TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function AgingTable({ rows, partyLabel }: { rows: any[]; partyLabel: string }) {
  const summary = buckets.map((b) => ({ label: b.label, total: rows.filter((r) => r.bucket === b.label).reduce((s, r) => s + r.outstanding, 0) }));
  const grand = summary.reduce((s, x) => s + x.total, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        {summary.map((s) => (
          <Card key={s.label}><CardContent className="p-3"><div className="text-xs text-muted-foreground">{s.label}</div><div className="text-lg font-bold font-mono">{fmt(s.total)}</div></CardContent></Card>
        ))}
        <Card className="border-primary/40 bg-primary/5"><CardContent className="p-3"><div className="text-xs text-muted-foreground">Total</div><div className="text-lg font-bold font-mono">{fmt(grand)}</div></CardContent></Card>
      </div>
      <div className="rounded-lg border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase">
            <tr><th className="p-2 text-left">Invoice</th><th className="p-2 text-left">{partyLabel}</th><th className="p-2 text-left">Date</th><th className="p-2 text-left">Due</th><th className="p-2 text-left">Days</th><th className="p-2 text-right">Outstanding</th><th className="p-2 text-left">Bucket</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Nothing outstanding 🎉</td></tr> :
              rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-2 font-mono text-xs">{r.invoice_no}</td>
                  <td className="p-2">{r.party}</td>
                  <td className="p-2">{r.invoice_date}</td>
                  <td className="p-2">{r.due_date ?? "—"}</td>
                  <td className={"p-2 " + (r.days > 30 ? "text-rose-700 font-medium" : "")}>{r.days}</td>
                  <td className="p-2 text-right font-mono">{fmt(r.outstanding)}</td>
                  <td className="p-2 text-xs">{r.bucket}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
