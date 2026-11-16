import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Activity, Wallet, ShieldCheck, CalendarClock, TrendingUp, Receipt, Loader2 } from "lucide-react";
import { differenceInCalendarDays, format } from "date-fns";
import { fmtCompactINR as fmtL, fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$projectId/cockpit")({
  component: Cockpit,
});

function Cockpit() {
  const { projectId } = Route.useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["project-cockpit", projectId],
    queryFn: async () => {
      const [proj, milestones, raBills, invoices, dpr] = await Promise.all([
        supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
        supabase.from("project_milestones").select("*").eq("project_id", projectId),
        supabase.from("ra_bills").select("*").eq("project_id", projectId).order("bill_date", { ascending: false }),
        supabase.from("gst_invoices").select("id,total,paid_amount,status,invoice_date").eq("project_id", projectId),
        supabase.from("daily_site_reports").select("report_date,manpower").eq("project_id", projectId).order("report_date", { ascending: false }).limit(7),
      ]);
      return {
        project: proj.data,
        milestones: milestones.data ?? [],
        raBills: raBills.data ?? [],
        invoices: invoices.data ?? [],
        dpr: dpr.data ?? [],
      };
    },
  });

  if (isLoading || !data?.project) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-3 space-y-2 h-[110px]"><div className="h-3 w-20 bg-muted rounded animate-pulse" /><div className="h-6 w-24 bg-muted rounded animate-pulse" /><div className="h-1.5 w-full bg-muted rounded animate-pulse" /></CardContent></Card>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4 space-y-3 h-[200px]"><div className="h-4 w-32 bg-muted rounded animate-pulse" /><div className="h-2 w-full bg-muted rounded animate-pulse" /><div className="h-2 w-full bg-muted rounded animate-pulse" /><div className="h-2 w-3/4 bg-muted rounded animate-pulse" /></CardContent></Card>
          ))}
        </div>
        <div className="flex items-center justify-center text-xs text-muted-foreground"><Loader2 className="h-3 w-3 mr-2 animate-spin" /> Loading cockpit…</div>
      </div>
    );
  }

  const p = data.project as any;
  const today = new Date();
  const endDate = p.end_date ? new Date(p.end_date) : null;
  const startDate = p.start_date ? new Date(p.start_date) : null;
  const daysRemaining = endDate ? differenceInCalendarDays(endDate, today) : null;
  const totalDays = startDate && endDate ? Math.max(1, differenceInCalendarDays(endDate, startDate)) : null;
  const elapsedDays = startDate ? Math.max(0, differenceInCalendarDays(today, startDate)) : 0;
  const timeProgressPct = totalDays ? Math.min(100, Math.round((elapsedDays / totalDays) * 100)) : 0;

  const physicalPct = Number(p.progress_pct ?? 0);
  const contractValue = Number(p.contract_value ?? 0);

  const grossBilled = data.raBills.reduce((s: number, b: any) => s + Number(b.gross_value || b.amount || 0), 0);
  const netBilled = data.raBills.reduce((s: number, b: any) => s + Number(b.net_payable || 0), 0);
  const retentionHeld = data.raBills.reduce((s: number, b: any) => s + Number(b.retention_amount || 0), 0);
  const mobilizationRecovered = data.raBills.reduce((s: number, b: any) => s + Number(b.mobilization_recovery || 0), 0);

  const invoicedTotal = data.invoices.reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const collected = data.invoices.reduce((s: number, i: any) => s + Number(i.paid_amount || 0), 0);
  const outstanding = invoicedTotal - collected;

  const billedPctOfContract = contractValue > 0 ? (grossBilled / contractValue) * 100 : 0;
  const collectedPctOfInvoiced = invoicedTotal > 0 ? (collected / invoicedTotal) * 100 : 0;

  // Variance: physical vs financial vs schedule
  const physVsTime = physicalPct - timeProgressPct;
  const physVsBilled = physicalPct - billedPctOfContract;

  const milestoneStats = (() => {
    const total = data.milestones.length;
    const done = data.milestones.filter((m: any) => Number(m.completion_pct || 0) >= 100).length;
    const upcoming = data.milestones
      .filter((m: any) => m.target_date && Number(m.completion_pct || 0) < 100)
      .sort((a: any, b: any) => (a.target_date > b.target_date ? 1 : -1))
      .slice(0, 3);
    return { total, done, upcoming };
  })();

  const overdue = endDate && daysRemaining !== null && daysRemaining < 0;
  const scheduleSlip = physVsTime < -10;

  return (
    <div className="space-y-4">
      {/* Top KPI grid */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={<Activity className="h-4 w-4" />}
          label="Physical Progress"
          value={`${physicalPct}%`}
          sub={
            <div className="space-y-1">
              <Progress value={physicalPct} className="h-1.5" />
              <div className="text-[11px] text-muted-foreground">Time elapsed: {timeProgressPct}%</div>
            </div>
          }
          tone={physVsTime < -10 ? "danger" : physVsTime < 0 ? "warn" : "ok"}
        />
        <KpiCard
          icon={<Wallet className="h-4 w-4" />}
          label="Billed to Date (Gross)"
          value={fmtL(grossBilled)}
          sub={
            <div className="space-y-1">
              <Progress value={Math.min(100, billedPctOfContract)} className="h-1.5" />
              <div className="text-[11px] text-muted-foreground">{billedPctOfContract.toFixed(1)}% of contract · Net {fmtL(netBilled)}</div>
            </div>
          }
        />
        <KpiCard
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Retention Held"
          value={fmtL(retentionHeld)}
          sub={
            <div className="text-[11px] text-muted-foreground">
              {grossBilled > 0 ? `${((retentionHeld / grossBilled) * 100).toFixed(1)}% of gross billed` : "—"}
              <div>Mob. recovered: {fmtL(mobilizationRecovered)}</div>
            </div>
          }
        />
        <KpiCard
          icon={<CalendarClock className="h-4 w-4" />}
          label="Days Remaining"
          value={
            daysRemaining === null
              ? "—"
              : overdue
              ? `${Math.abs(daysRemaining)}d overdue`
              : `${daysRemaining}d`
          }
          sub={
            <div className="text-[11px] text-muted-foreground">
              {endDate ? `End: ${format(endDate, "dd MMM yyyy")}` : "No end date set"}
              {totalDays && <div>{elapsedDays} of {totalDays} days elapsed</div>}
            </div>
          }
          tone={overdue ? "danger" : daysRemaining !== null && daysRemaining < 30 ? "warn" : "ok"}
        />
      </div>

      {/* Variance + Collections row */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><TrendingUp className="h-4 w-4" /> Schedule vs Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Bar label="Physical" pct={physicalPct} />
            <Bar label="Time elapsed" pct={timeProgressPct} tone="muted" />
            <Bar label="Billed (gross)" pct={Math.min(100, billedPctOfContract)} tone="muted" />
            <div className="flex items-center justify-between pt-2 border-t text-xs">
              <span className="text-muted-foreground">Physical vs schedule</span>
              <Badge variant={physVsTime < -10 ? "destructive" : physVsTime < 0 ? "secondary" : "outline"}>
                {physVsTime >= 0 ? "+" : ""}{physVsTime.toFixed(1)}%
              </Badge>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Physical vs billed</span>
              <Badge variant={physVsBilled < -10 ? "destructive" : "outline"}>
                {physVsBilled >= 0 ? "+" : ""}{physVsBilled.toFixed(1)}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><Receipt className="h-4 w-4" /> Collections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <KvRow label="Invoiced" value={fmtINR(invoicedTotal)} />
            <KvRow label="Collected" value={fmtINR(collected)} accent="ok" />
            <KvRow label="Outstanding" value={fmtINR(outstanding)} accent={outstanding > 0 ? "warn" : "ok"} />
            <div className="space-y-1 pt-1">
              <Progress value={collectedPctOfInvoiced} className="h-1.5" />
              <div className="text-[11px] text-muted-foreground text-right">{collectedPctOfInvoiced.toFixed(1)}% collected</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Milestones & Recent DPR</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-xs text-muted-foreground">
              {milestoneStats.done} of {milestoneStats.total} milestones complete
            </div>
            {milestoneStats.upcoming.length === 0 && (
              <div className="text-xs text-muted-foreground">No upcoming milestones.</div>
            )}
            {milestoneStats.upcoming.map((m: any) => (
              <div key={m.id} className="text-xs">
                <div className="flex items-center justify-between">
                  <span className="truncate font-medium">{m.name}</span>
                  <span className="text-muted-foreground">{m.target_date ? format(new Date(m.target_date), "dd MMM") : "—"}</span>
                </div>
                <Progress value={Number(m.completion_pct ?? 0)} className="h-1 mt-1" />
              </div>
            ))}
            <div className="pt-2 border-t">
              <div className="text-xs font-medium mb-1">Last 7 site reports</div>
              {data.dpr.length === 0 && <div className="text-xs text-muted-foreground">No DSR yet.</div>}
              <div className="grid grid-cols-7 gap-1">
                {data.dpr.slice().reverse().map((d: any, i: number) => {
                  const mp = d.manpower && typeof d.manpower === "object"
                    ? Object.values(d.manpower as Record<string, any>).reduce((s: number, v: any) => s + (Number(v) || 0), 0)
                    : Number(d.manpower ?? 0);
                  const h = Math.min(100, mp ? Math.max(10, Math.min(100, mp * 2)) : 4);
                  return (
                    <div key={i} className="text-center" title={`${d.report_date}: ${mp} on site`}>
                      <div className="h-10 bg-muted rounded relative overflow-hidden">
                        <div className="absolute bottom-0 left-0 right-0 bg-primary" style={{ height: `${h}%` }} />
                      </div>
                      <div className="text-[9px] text-muted-foreground mt-0.5">{format(new Date(d.report_date), "dd")}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts strip */}
      {(overdue || scheduleSlip || outstanding > contractValue * 0.1) && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="p-3 text-xs space-y-1">
            <div className="font-semibold text-destructive">Attention</div>
            {overdue && <div>· Project is past its end date.</div>}
            {scheduleSlip && <div>· Physical progress lags time elapsed by more than 10%.</div>}
            {outstanding > contractValue * 0.1 && contractValue > 0 && (
              <div>· Outstanding receivables exceed 10% of contract value.</div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function KpiCard({
  icon, label, value, sub, tone = "ok",
}: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "ok" | "warn" | "danger" }) {
  const ring =
    tone === "danger" ? "ring-1 ring-destructive/40" : tone === "warn" ? "ring-1 ring-amber-500/40" : "";
  return (
    <Card className={ring}>
      <CardContent className="p-3 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{label}</span>
          <span>{icon}</span>
        </div>
        <div className="text-xl font-semibold">{value}</div>
        {sub}
      </CardContent>
    </Card>
  );
}

function Bar({ label, pct, tone }: { label: string; pct: number; tone?: "muted" }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className={tone === "muted" ? "text-muted-foreground" : "font-medium"}>{label}</span>
        <span className="font-mono text-xs">{pct.toFixed(0)}%</span>
      </div>
      <Progress value={Math.max(0, Math.min(100, pct))} className="h-1.5" />
    </div>
  );
}

function KvRow({ label, value, accent }: { label: string; value: string; accent?: "ok" | "warn" }) {
  const cls = accent === "warn" ? "text-amber-600" : accent === "ok" ? "text-emerald-600" : "";
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono font-semibold ${cls}`}>{value}</span>
    </div>
  );
}
