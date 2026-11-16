import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { fmtINR } from "@/lib/format";
import { useMemo } from "react";

export const Route = createFileRoute("/_authenticated/subcontractors/$id/dashboard")({ component: SubconDashboard });

function SubconDashboard() {
  const { id } = Route.useParams();

  const { data: vendor } = useQuery({
    queryKey: ["sub-dash", id],
    queryFn: async () => (await supabase.from("vendors").select("*").eq("id", id).maybeSingle()).data,
  });
  const { data: wos = [] } = useQuery({
    queryKey: ["sub-dash-wos", id],
    queryFn: async () => (await supabase.from("work_orders").select("*,projects(name)").eq("subcontractor_id", id)).data ?? [],
  });
  const { data: bills = [] } = useQuery({
    queryKey: ["sub-dash-bills", id],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("*").eq("subcontractor_id", id).order("bill_date", { ascending: false })).data ?? [],
  });
  const { data: charges = [] } = useQuery({
    queryKey: ["sub-dash-bc", id],
    queryFn: async () => (await supabase.from("sc_back_charges").select("*").eq("subcontractor_id", id).order("charge_date", { ascending: false })).data ?? [],
  });
  const { data: releases = [] } = useQuery({
    queryKey: ["sub-dash-rel", id],
    queryFn: async () => (await supabase.from("sc_retention_releases").select("*").eq("subcontractor_id", id)).data ?? [],
  });
  // NCR linkage to subcontractor not yet modeled; placeholder so KPI tile renders 0.
  const ncrs: any[] = [];

  const kpis = useMemo(() => {
    const turnover = (bills as any[]).reduce((s, b) => s + Number(b.this_certified || 0), 0);
    const netPay = (bills as any[]).reduce((s, b) => s + Number(b.net_payable || 0), 0);
    const paid = (bills as any[]).reduce((s, b) => s + Number(b.amount_paid || 0), 0);
    const retentionHeld = (bills as any[]).reduce((s, b) => s + Number(b.retention_amount || 0), 0);
    const retentionReleased = (releases as any[]).reduce((s, r) => s + Number(r.amount || 0), 0);
    const retentionOutstanding = retentionHeld - retentionReleased;
    const bcTotal = (charges as any[]).reduce((s, c) => s + Number(c.amount || 0), 0);
    const onTimeBills = (bills as any[]).filter((b) => b.status === "paid" || b.status === "certified").length;
    const onTimePct = bills.length ? Math.round((onTimeBills / bills.length) * 100) : 0;
    const activeWOs = (wos as any[]).filter((w) => !["completed", "closed"].includes(w.status)).length;
    return { turnover, netPay, paid, retentionHeld, retentionReleased, retentionOutstanding, bcTotal, onTimePct, activeWOs };
  }, [bills, releases, charges, wos]);

  // monthly turnover (last 12 months)
  const monthly = useMemo(() => {
    const now = new Date();
    const buckets: { label: string; value: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ label: d.toLocaleDateString(undefined, { month: "short", year: "2-digit" }), value: 0 });
    }
    for (const b of bills as any[]) {
      const d = new Date(b.bill_date);
      const idx = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
      const slot = 11 - idx;
      if (slot >= 0 && slot < 12) buckets[slot].value += Number(b.this_certified || 0);
    }
    return buckets;
  }, [bills]);
  const max = Math.max(1, ...monthly.map((m) => m.value));

  return (
    <div>
      <Link to="/subcontractors/$id" params={{ id }}><Button variant="ghost" size="sm" className="mb-2"><ArrowLeft className="h-4 w-4 mr-1" />Profile</Button></Link>
      <PageHeader
        title={`${vendor?.name ?? "Subcontractor"} · Performance`}
        subtitle={`Onboarded ${vendor?.onboarded_at ? new Date(vendor.onboarded_at).toLocaleDateString() : "—"}`}
        action={vendor?.onboarding_status && <Badge variant={vendor.onboarding_status === "approved" ? "default" : "outline"} className="capitalize">{vendor.onboarding_status}</Badge>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Stat label="Turnover (lifetime)">{fmtINR(kpis.turnover)}</Stat>
        <Stat label="Net payable">{fmtINR(kpis.netPay)}</Stat>
        <Stat label="Outstanding">{fmtINR(kpis.netPay - kpis.paid)}</Stat>
        <Stat label="Active WOs">{kpis.activeWOs}</Stat>
        <Stat label="Retention outstanding" highlight>{fmtINR(kpis.retentionOutstanding)}</Stat>
        <Stat label="Back-charges (total)">{fmtINR(kpis.bcTotal)}</Stat>
        <Stat label="Bills certified+paid %">{kpis.onTimePct}%</Stat>
        <Stat label="NCRs raised">{ncrs.length}</Stat>
      </div>

      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="text-sm font-semibold mb-2">Monthly turnover (last 12 months)</div>
          <div className="flex items-end gap-1 h-32">
            {monthly.map((m) => (
              <div key={m.label} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full bg-primary/80 rounded-t" style={{ height: `${(m.value / max) * 100}%`, minHeight: m.value ? 2 : 0 }} title={`${m.label}: ${fmtINR(m.value)}`} />
                <div className="text-[10px] text-muted-foreground">{m.label}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-sm font-semibold mb-2">Work orders ({wos.length})</div>
            {!wos.length ? <Empty>None.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">WO</th><th className="text-left">Project</th><th className="text-right">Value</th><th className="text-left">Status</th></tr></thead>
                <tbody>
                  {(wos as any[]).map((w) => (
                    <tr key={w.id} className="border-t">
                      <td className="py-1.5 font-mono"><Link to="/work-orders/$woId" params={{ woId: w.id }} className="hover:underline">{w.wo_no}</Link></td>
                      <td>{w.projects?.name ?? "—"}</td>
                      <td className="text-right font-mono">{fmtINR(w.value)}</td>
                      <td className="capitalize">{w.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="text-sm font-semibold mb-2">Back-charge history ({charges.length})</div>
            {!charges.length ? <Empty>No charges.</Empty> : (
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">#</th><th className="text-left">Date</th><th className="text-left">Type</th><th className="text-right">Amount</th><th className="text-left">Status</th></tr></thead>
                <tbody>
                  {(charges as any[]).slice(0, 15).map((c) => (
                    <tr key={c.id} className="border-t"><td className="py-1.5 font-mono">{c.charge_no}</td><td>{c.charge_date}</td><td className="capitalize">{c.type}</td><td className="text-right font-mono">{fmtINR(c.amount)}</td><td className="capitalize">{c.status}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {!!ncrs.length && (
          <Card className="lg:col-span-2">
            <CardContent className="p-4">
              <div className="text-sm font-semibold mb-2">NCRs ({ncrs.length})</div>
              <table className="w-full text-xs">
                <thead className="text-muted-foreground"><tr><th className="text-left py-1">NCR #</th><th className="text-left">Severity</th><th className="text-left">Status</th><th className="text-left">Summary</th></tr></thead>
                <tbody>
                  {(ncrs as any[]).slice(0, 10).map((n) => (
                    <tr key={n.id} className="border-t"><td className="py-1.5 font-mono">{n.ncr_no}</td><td className="capitalize">{n.severity ?? "—"}</td><td className="capitalize">{n.status}</td><td className="text-xs text-muted-foreground truncate max-w-md">{n.description}</td></tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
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
