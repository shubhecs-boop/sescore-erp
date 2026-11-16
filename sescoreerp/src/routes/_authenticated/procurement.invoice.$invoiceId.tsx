import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, ExternalLink, FileText, Package, Wallet, GitMerge, AlertTriangle } from "lucide-react";
import { format, differenceInDays } from "date-fns";
import { VarianceApprovalCard } from "@/components/procurement/VarianceApprovalCard";

function InvoiceErrorBoundary({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="p-6 space-y-3">
      <div className="text-destructive font-semibold">Failed to load invoice</div>
      <div className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</div>
      <Button size="sm" onClick={() => { router.invalidate(); reset(); }}>Retry</Button>
    </div>
  );
}

function InvoiceNotFound() {
  return (
    <div className="p-6 space-y-3">
      <div className="font-semibold">Invoice not found</div>
      <Button asChild size="sm" variant="outline">
        <Link to="/procurement/aging"><ArrowLeft className="w-4 h-4 mr-1" />Back to Aging</Link>
      </Button>
    </div>
  );
}

export const Route = createFileRoute("/_authenticated/procurement/invoice/$invoiceId")({
  component: VendorInvoiceDetailPage,
  errorComponent: ({ error, reset }) => <InvoiceErrorBoundary error={error} reset={reset} />,
  notFoundComponent: () => <InvoiceNotFound />,
});


const inr = (n: number) =>
  `₹${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
const fmt = (d?: string | null) => (d ? format(new Date(d), "dd MMM yyyy") : "—");

interface Loaded {
  invoice: any;
  vendor: any | null;
  po: any | null;
  grns: any[];        // grns to show (by grn_id, else by po_id)
  grnLines: any[];    // lines for those grns (with item_master joined)
  payments: any[];    // payments for the same po_id (+vendor)
}

function VendorInvoiceDetailPage() {
  const { invoiceId } = Route.useParams();
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      try {
        const { data: inv, error: invErr } = await supabase
          .from("vendor_invoices")
          .select("*, vendors(id,name,gstin,category)")
          .eq("id", invoiceId)
          .maybeSingle();
        if (invErr) throw invErr;
        if (!inv) { if (!cancelled) { setData(null); setLoading(false); } return; }

        const [poRes, paymentsRes, grnsRes] = await Promise.all([
          inv.po_id
            ? supabase.from("purchase_orders").select("*, projects:project_id(id,name)").eq("id", inv.po_id).maybeSingle()
            : Promise.resolve({ data: null, error: null } as any),
          inv.po_id
            ? supabase.from("vendor_payments").select("*").eq("po_id", inv.po_id).order("paid_on", { ascending: false })
            : supabase.from("vendor_payments").select("*").eq("vendor_id", inv.vendor_id).order("paid_on", { ascending: false }),
          inv.grn_id
            ? supabase.from("grns").select("*").eq("id", inv.grn_id)
            : (inv.po_id
                ? supabase.from("grns").select("*").eq("po_id", inv.po_id)
                : Promise.resolve({ data: [], error: null } as any)),
        ]);

        const grns = grnsRes.data ?? [];
        const grnIds = grns.map((g: any) => g.id);
        const linesRes = grnIds.length
          ? await supabase
              .from("grn_lines")
              .select("*, item_master:item_id(id,name,code,uom)")
              .in("grn_id", grnIds)
          : { data: [], error: null } as any;

        if (cancelled) return;
        setData({
          invoice: inv,
          vendor: inv.vendors,
          po: poRes?.data ?? null,
          grns,
          grnLines: linesRes.data ?? [],
          payments: paymentsRes.data ?? [],
        });
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [invoiceId]);

  const totals = useMemo(() => {
    if (!data) return null;
    const paid = data.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const invTotal = Number(data.invoice.total_amount || 0);
    const outstanding = Math.max(invTotal - paid, 0);
    const grnAccepted = data.grnLines.reduce(
      (s, l) => s + (Number(l.qty_accepted ?? l.qty_received ?? 0) * Number(l.rate || 0)),
      0,
    );
    const poTotal = Number(data.po?.grand_total ?? 0);
    const dueRef = data.invoice.due_date ?? data.invoice.invoice_date;
    const daysPastDue = differenceInDays(new Date(), new Date(dueRef));
    return { paid, invTotal, outstanding, grnAccepted, poTotal, daysPastDue };
  }, [data]);

  if (loading) return <div className="p-6 text-muted-foreground">Loading invoice…</div>;
  if (error)   return <div className="p-6 text-destructive">{error}</div>;
  if (!data)   return (
    <div className="p-6 space-y-3">
      <div className="font-semibold">Invoice not found</div>
      <Button asChild size="sm" variant="outline">
        <Link to="/procurement/aging"><ArrowLeft className="w-4 h-4 mr-1" />Back to Aging</Link>
      </Button>
    </div>
  );

  const { invoice, vendor, po, grns, grnLines, payments } = data;
  const t = totals!;

  // Tier
  let tier: { label: string; cls: string } | null = null;
  if (invoice.status !== "paid") {
    if (t.daysPastDue >= 30) tier = { label: `Critical · ${t.daysPastDue}d overdue`, cls: "bg-destructive text-destructive-foreground" };
    else if (t.daysPastDue >= 1) tier = { label: `Overdue · ${t.daysPastDue}d`, cls: "bg-orange-500 text-white" };
    else if (t.daysPastDue >= -7) tier = { label: `Due soon · ${Math.abs(t.daysPastDue)}d`, cls: "bg-amber-500 text-white" };
  }

  const matchBadge = (s: string) =>
    s === "matched" ? <Badge className="bg-emerald-600 hover:bg-emerald-600">Matched</Badge>
    : s === "variance" ? <Badge className="bg-amber-500 hover:bg-amber-500">Variance</Badge>
    : <Badge variant="outline">Unmatched</Badge>;

  const deltaCell = (v: number) => {
    const cls = Math.abs(v) < 1 ? "text-emerald-600"
      : Math.abs(v) < t.invTotal * 0.05 ? "text-amber-600"
      : "text-destructive";
    return <span className={`font-semibold tabular-nums ${cls}`}>{v >= 0 ? "+" : ""}{inr(v)}</span>;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="ghost">
            <Link to="/procurement/aging"><ArrowLeft className="w-4 h-4 mr-1" />Back to Aging</Link>
          </Button>
          <div>
            <div className="text-xs text-muted-foreground">Vendor invoice</div>
            <div className="text-2xl font-bold tracking-tight">{invoice.invoice_no}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {tier && <Badge className={tier.cls}><AlertTriangle className="w-3 h-3 mr-1" />{tier.label}</Badge>}
          {matchBadge(invoice.match_status)}
          <Badge variant="outline" className="capitalize">{invoice.status}</Badge>
          {invoice.file_url && (
            <Button asChild size="sm" variant="outline">
              <a href={invoice.file_url} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4 mr-1" />Open file</a>
            </Button>
          )}
        </div>
      </div>

      {/* Header card */}
      <Card className="p-5">
        <div className="grid md:grid-cols-4 gap-5">
          <div>
            <div className="text-xs text-muted-foreground mb-1">Vendor</div>
            <div className="font-semibold">{vendor?.name ?? "—"}</div>
            <div className="text-xs text-muted-foreground">{vendor?.gstin ?? ""}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Invoice date</div>
            <div className="font-medium">{fmt(invoice.invoice_date)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Due date</div>
            <div className="font-medium">{fmt(invoice.due_date)}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Notes</div>
            <div className="text-sm">{invoice.notes || "—"}</div>
          </div>
        </div>
        <Separator className="my-5" />
        <div className="grid md:grid-cols-5 gap-5 text-sm">
          <div><div className="text-xs text-muted-foreground">Basic</div><div className="font-semibold tabular-nums">{inr(invoice.basic_amount)}</div></div>
          <div><div className="text-xs text-muted-foreground">GST</div><div className="font-semibold tabular-nums">{inr(invoice.gst_amount)}</div></div>
          <div><div className="text-xs text-muted-foreground">Total</div><div className="font-semibold tabular-nums">{inr(t.invTotal)}</div></div>
          <div><div className="text-xs text-muted-foreground">Paid</div><div className="font-semibold tabular-nums text-emerald-600">{inr(t.paid)}</div></div>
          <div><div className="text-xs text-muted-foreground">Outstanding</div><div className={`font-semibold tabular-nums ${t.outstanding > 0 ? "text-destructive" : "text-emerald-600"}`}>{inr(t.outstanding)}</div></div>
        </div>
      </Card>

      {/* Linked PO */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4"><FileText className="w-4 h-4" /><h2 className="font-semibold">Linked Purchase Order</h2></div>
        {po ? (
          <div className="grid md:grid-cols-5 gap-5 text-sm">
            <div><div className="text-xs text-muted-foreground">PO no</div><div className="font-semibold">{po.po_no ?? "—"}</div></div>
            <div><div className="text-xs text-muted-foreground">PO date</div><div>{fmt(po.po_date)}</div></div>
            <div><div className="text-xs text-muted-foreground">Delivery date</div><div>{fmt(po.delivery_date)}</div></div>
            <div><div className="text-xs text-muted-foreground">Project</div><div>{po.projects?.name ?? "—"}</div></div>
            <div><div className="text-xs text-muted-foreground">Status</div><Badge variant="outline" className="capitalize">{po.status}</Badge></div>
            <div className="md:col-span-5"><div className="text-xs text-muted-foreground">Grand total</div><div className="font-semibold tabular-nums">{inr(po.grand_total)}</div></div>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">No PO linked to this invoice.</div>
        )}
      </Card>

      {/* GRN lines */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4"><Package className="w-4 h-4" /><h2 className="font-semibold">GRN lines</h2></div>
        {grns.length === 0 && <div className="text-sm text-muted-foreground">No GRNs linked.</div>}
        {grns.map(g => {
          const lines = grnLines.filter(l => l.grn_id === g.id);
          const subTotal = lines.reduce((s, l) => s + (Number(l.qty_accepted ?? l.qty_received ?? 0) * Number(l.rate || 0)), 0);
          return (
            <div key={g.id} className="mb-5 last:mb-0">
              <div className="flex items-center gap-3 mb-2 text-sm">
                <span className="font-semibold">{g.grn_no}</span>
                <span className="text-muted-foreground">{fmt(g.received_at)}</span>
                <Badge variant="outline" className="capitalize">{g.status}</Badge>
              </div>
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left p-2">Item</th>
                      <th className="text-right p-2">Qty received</th>
                      <th className="text-right p-2">Qty accepted</th>
                      <th className="text-right p-2">Rate</th>
                      <th className="text-right p-2">Line value</th>
                      <th className="text-left p-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No lines.</td></tr>}
                    {lines.map(l => {
                      const qty = Number(l.qty_accepted ?? l.qty_received ?? 0);
                      return (
                        <tr key={l.id} className="border-t">
                          <td className="p-2">
                            <div className="font-medium">{l.item_master?.name ?? "—"}</div>
                            <div className="text-xs text-muted-foreground">{l.item_master?.code ?? ""} {l.item_master?.uom ? `· ${l.item_master.uom}` : ""}</div>
                          </td>
                          <td className="p-2 text-right tabular-nums">{Number(l.qty_received || 0)}</td>
                          <td className="p-2 text-right tabular-nums">{l.qty_accepted ?? "—"}</td>
                          <td className="p-2 text-right tabular-nums">{inr(Number(l.rate || 0))}</td>
                          <td className="p-2 text-right tabular-nums">{inr(qty * Number(l.rate || 0))}</td>
                          <td className="p-2 text-muted-foreground">{l.remarks ?? ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {lines.length > 0 && (
                    <tfoot>
                      <tr className="border-t bg-muted/30 font-semibold">
                        <td className="p-2 text-right" colSpan={4}>GRN value</td>
                        <td className="p-2 text-right tabular-nums">{inr(subTotal)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          );
        })}
      </Card>

      {/* Payments */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4"><Wallet className="w-4 h-4" /><h2 className="font-semibold">Matched payments</h2></div>
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left p-2">Paid on</th>
                <th className="text-left p-2">Reference</th>
                <th className="text-right p-2">Amount</th>
                <th className="text-left p-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No payments recorded against this PO.</td></tr>}
              {payments.map(p => (
                <tr key={p.id} className="border-t">
                  <td className="p-2">{fmt(p.paid_on)}</td>
                  <td className="p-2">{p.reference ?? "—"}</td>
                  <td className="p-2 text-right tabular-nums">{inr(Number(p.amount || 0))}</td>
                  <td className="p-2 text-muted-foreground">{p.notes ?? ""}</td>
                </tr>
              ))}
            </tbody>
            {payments.length > 0 && (
              <tfoot>
                <tr className="border-t bg-muted/30 font-semibold">
                  <td className="p-2 text-right" colSpan={2}>Total paid</td>
                  <td className="p-2 text-right tabular-nums">{inr(t.paid)}</td>
                  <td className="p-2 text-right text-muted-foreground">Outstanding {inr(t.outstanding)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {!invoice.po_id && (
          <div className="text-xs text-muted-foreground mt-2">Note: invoice has no PO link; showing all payments to vendor.</div>
        )}
      </Card>

      {/* Variance / 3-Way Match */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4"><GitMerge className="w-4 h-4" /><h2 className="font-semibold">3-Way match &amp; variance</h2></div>
        <div className="grid md:grid-cols-3 gap-4 text-sm">
          <div className="rounded border p-4">
            <div className="text-xs text-muted-foreground">PO grand total</div>
            <div className="font-semibold tabular-nums text-lg">{po ? inr(t.poTotal) : "—"}</div>
          </div>
          <div className="rounded border p-4">
            <div className="text-xs text-muted-foreground">GRN accepted value</div>
            <div className="font-semibold tabular-nums text-lg">{inr(t.grnAccepted)}</div>
          </div>
          <div className="rounded border p-4">
            <div className="text-xs text-muted-foreground">Invoice total</div>
            <div className="font-semibold tabular-nums text-lg">{inr(t.invTotal)}</div>
          </div>
        </div>
        <Separator className="my-5" />
        <div className="grid md:grid-cols-3 gap-4 text-sm">
          <div className="flex items-center justify-between rounded border p-3">
            <span className="text-muted-foreground">PO ↔ GRN</span>
            {po ? deltaCell(t.grnAccepted - t.poTotal) : <span className="text-muted-foreground">—</span>}
          </div>
          <div className="flex items-center justify-between rounded border p-3">
            <span className="text-muted-foreground">GRN ↔ Invoice</span>
            {deltaCell(t.invTotal - t.grnAccepted)}
          </div>
          <div className="flex items-center justify-between rounded border p-3">
            <span className="text-muted-foreground">PO ↔ Invoice</span>
            {po ? deltaCell(t.invTotal - t.poTotal) : <span className="text-muted-foreground">—</span>}
          </div>
        </div>
        <div className="mt-4 text-xs text-muted-foreground">
          Stored variance on invoice: <span className="font-medium tabular-nums">{inr(Number(invoice.variance_amount || 0))}</span> · match status {matchBadge(invoice.match_status)}
        </div>
      </Card>

      {(po && Math.abs(t.invTotal - t.poTotal) > 1) || invoice.match_status === "variance" ? (
        <VarianceApprovalCard
          invoiceId={invoice.id}
          variance={po ? t.invTotal - t.poTotal : Number(invoice.variance_amount || 0)}
        />
      ) : null}
    </div>
  );
}
