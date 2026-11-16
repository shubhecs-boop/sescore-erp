import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, FileText, Receipt, ShieldCheck, AlertOctagon } from "lucide-react";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/work-orders/$woId")({ component: WODetail });

function WODetail() {
  const { woId } = Route.useParams();

  const { data: wo } = useQuery({
    queryKey: ["wo", woId],
    queryFn: async () => (await supabase.from("work_orders").select("*,vendors:subcontractor_id(*),projects(id,name)").eq("id", woId).maybeSingle()).data,
  });
  const { data: lines = [] } = useQuery({
    queryKey: ["wo-lines", woId],
    queryFn: async () => (await supabase.from("work_order_lines").select("*").eq("wo_id", woId).order("sort_order")).data ?? [],
  });
  const { data: bills = [] } = useQuery({
    queryKey: ["wo-bills", woId],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("*").eq("wo_id", woId).order("bill_date", { ascending: false })).data ?? [],
  });
  const { data: charges = [] } = useQuery({
    queryKey: ["wo-bc", woId],
    queryFn: async () => (await supabase.from("sc_back_charges").select("*").eq("wo_id", woId).order("charge_date", { ascending: false })).data ?? [],
  });
  const { data: releases = [] } = useQuery({
    queryKey: ["wo-rel", woId],
    queryFn: async () => (await supabase.from("sc_retention_releases").select("*").eq("wo_id", woId).order("release_date", { ascending: false })).data ?? [],
  });

  if (!wo) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  const totalCertified = (bills as any[]).reduce((s, b) => s + Number(b.this_certified || 0), 0);
  const totalNetPay = (bills as any[]).reduce((s, b) => s + Number(b.net_payable || 0), 0);
  const totalPaid = (bills as any[]).reduce((s, b) => s + Number(b.amount_paid || 0), 0);
  const retentionHeld = (bills as any[]).reduce((s, b) => s + Number(b.retention_amount || 0), 0);
  const retentionReleased = (releases as any[]).reduce((s, r) => s + Number(r.amount || 0), 0);
  const retentionOutstanding = retentionHeld - retentionReleased;
  const bcTotal = (charges as any[]).reduce((s, c) => s + Number(c.amount || 0), 0);
  const bcApplied = (charges as any[]).filter((c) => c.status === "applied").reduce((s, c) => s + Number(c.amount || 0), 0);
  const woValue = Number(wo.value || 0);
  const pctCertified = woValue > 0 ? Math.min(100, Math.round((totalCertified / woValue) * 100)) : 0;
  const pctExecuted = (() => {
    const totalAwarded = (lines as any[]).reduce((s, l) => s + Number(l.awarded_qty || 0) * Number(l.awarded_rate || 0), 0);
    const totalExecuted = (lines as any[]).reduce((s, l) => s + Number(l.executed_qty || 0) * Number(l.awarded_rate || 0), 0);
    return totalAwarded > 0 ? Math.round((totalExecuted / totalAwarded) * 100) : 0;
  })();
  const advanceOutstanding = Number(wo.advance_amount || 0) - Number(wo.advance_recovered || 0);

  return (
    <div>
      <Link to="/subcontractors/work-orders"><Button variant="ghost" size="sm" className="mb-2"><ArrowLeft className="h-4 w-4 mr-1" />All work orders</Button></Link>
      <PageHeader
        title={wo.wo_no}
        subtitle={`${wo.vendors?.name ?? "—"} · ${wo.projects?.name ?? "—"}`}
        action={<Badge variant="outline" className="capitalize">{wo.status}</Badge>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Stat label="Awarded">{fmtINR(woValue)}</Stat>
        <Stat label="Certified">{fmtINR(totalCertified)}<span className="text-xs text-muted-foreground ml-1">({pctCertified}%)</span></Stat>
        <Stat label="Net payable">{fmtINR(totalNetPay)}</Stat>
        <Stat label="Outstanding">{fmtINR(totalNetPay - totalPaid)}</Stat>
        <Stat label="Retention held">{fmtINR(retentionHeld)}</Stat>
        <Stat label="Retention released">{fmtINR(retentionReleased)}</Stat>
        <Stat label="Retention outstanding" highlight>{fmtINR(retentionOutstanding)}</Stat>
        <Stat label="Advance outstanding">{fmtINR(advanceOutstanding)}</Stat>
      </div>

      <Card className="mb-4">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Progress</div>
              <div className="text-xs text-muted-foreground">Executed value vs awarded</div>
            </div>
            <span className="text-sm font-mono">{pctExecuted}%</span>
          </div>
          <Progress value={pctExecuted} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-2 border-t">
            <div><div className="text-muted-foreground">Start</div><div>{wo.start_date ?? "—"}</div></div>
            <div><div className="text-muted-foreground">End</div><div>{wo.end_date ?? "—"}</div></div>
            <div><div className="text-muted-foreground">Retention %</div><div className="font-mono">{Number(wo.retention_pct ?? 0).toFixed(2)}</div></div>
            <div><div className="text-muted-foreground">Advance</div><div className="font-mono">{fmtINR(wo.advance_amount)} · recovered {fmtINR(wo.advance_recovered)}</div></div>
            {wo.scope && <div className="col-span-full"><div className="text-muted-foreground">Scope</div><div className="whitespace-pre-line">{wo.scope}</div></div>}
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2"><FileText className="h-4 w-4" /><div className="text-sm font-semibold">Lines ({lines.length})</div></div>
            {!lines.length ? <Empty>No lines.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">Description</th><th className="text-right">Awarded</th><th className="text-right">Executed</th><th className="text-right">Rate</th></tr></thead>
                <tbody>
                  {(lines as any[]).map((l) => (
                    <tr key={l.id} className="border-t"><td className="py-1.5">{l.description} {l.uom && <span className="text-muted-foreground">({l.uom})</span>}</td><td className="text-right font-mono">{Number(l.awarded_qty).toFixed(2)}</td><td className="text-right font-mono">{Number(l.executed_qty).toFixed(2)}</td><td className="text-right font-mono">{fmtINR(l.awarded_rate)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2"><Receipt className="h-4 w-4" /><div className="text-sm font-semibold">RA bills ({bills.length})</div></div>
            {!bills.length ? <Empty>No bills raised yet.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">Bill #</th><th className="text-left">Date</th><th className="text-right">Certified</th><th className="text-right">Net</th><th className="text-left">Status</th></tr></thead>
                <tbody>
                  {(bills as any[]).map((b) => (
                    <tr key={b.id} className="border-t">
                      <td className="py-1.5 font-mono"><Link to="/projects/$projectId/sc-bills" params={{ projectId: b.project_id }} className="hover:underline">{b.bill_no}</Link></td>
                      <td>{b.bill_date}</td>
                      <td className="text-right font-mono">{fmtINR(b.this_certified)}</td>
                      <td className="text-right font-mono">{fmtINR(b.net_payable)}</td>
                      <td className="capitalize">{b.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2"><ShieldCheck className="h-4 w-4" /><div className="text-sm font-semibold">Retention releases ({releases.length})</div></div>
            {!releases.length ? <Empty>Nothing released.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">Date</th><th className="text-left">Reason</th><th className="text-right">Amount</th><th className="text-left">Reference</th></tr></thead>
                <tbody>
                  {(releases as any[]).map((r) => (
                    <tr key={r.id} className="border-t"><td className="py-1.5">{r.release_date}</td><td className="capitalize">{r.reason.replace("_", " ")}</td><td className="text-right font-mono">{fmtINR(r.amount)}</td><td>{r.reference ?? "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2"><AlertOctagon className="h-4 w-4" /><div className="text-sm font-semibold">Back-charges ({charges.length})</div></div>
            <div className="text-xs text-muted-foreground mb-2">Total {fmtINR(bcTotal)} · applied {fmtINR(bcApplied)}</div>
            {!charges.length ? <Empty>No charges.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">Charge #</th><th className="text-left">Type</th><th className="text-right">Amount</th><th className="text-left">Status</th></tr></thead>
                <tbody>
                  {(charges as any[]).map((c) => (
                    <tr key={c.id} className="border-t"><td className="py-1.5 font-mono">{c.charge_no}</td><td className="capitalize">{c.type}</td><td className="text-right font-mono">{fmtINR(c.amount)}</td><td className="capitalize">{c.status}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, children, highlight }: { label: string; children: React.ReactNode; highlight?: boolean }) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className={`mt-1 text-sm font-semibold font-mono ${highlight ? "text-primary" : ""}`}>{children}</div></CardContent></Card>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-xs text-muted-foreground py-3">{children}</div>;
}
