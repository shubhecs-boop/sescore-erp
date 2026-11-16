import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Loader2, Lock, Sliders, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtCompactINR } from "@/lib/format";
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceLine,
} from "recharts";

export const Route = createFileRoute("/_authenticated/analytics/cashflow")({ component: CashflowForecast });
import { AnalyticsFilters, emptyFilters, type AnalyticsFilterValue } from "@/components/analytics-filters";

interface Row {
  week: string;
  weekStart: string;
  invoicedIn: number;
  pipelineIn: number;
  invoicedOut: number;
  pipelineOut: number;
  payrollOut: number;
  overheadsOut: number;
  inflow: number;
  outflow: number;
  net: number;
  cumulative: number;
}

const HORIZON_WEEKS = 13; // ~90 days

function weekStartISO(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() - x.getDay()); // Sunday
  x.setHours(0, 0, 0, 0);
  return x.toISOString().slice(0, 10);
}

function exportCsv(rows: Row[]) {
  const headers = ["Week", "WeekStart", "InvoicedIn", "PipelineIn", "InvoicedOut", "PipelineOut", "Payroll", "Overheads", "Inflow", "Outflow", "Net", "Cumulative"];
  const lines = [headers.join(",")];
  rows.forEach((r) => {
    lines.push([r.week, r.weekStart, r.invoicedIn, r.pipelineIn, r.invoicedOut, r.pipelineOut, r.payrollOut, r.overheadsOut, r.inflow, r.outflow, r.net, r.cumulative].map((v) => Math.round(Number(v) || 0)).join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `cashflow-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}

function CashflowForecast() {
  const { hasRole, loading: authLoading } = useAuth();
  const allowed = hasRole(["super_admin", "admin", "accounts", "project_manager"]);

  // ---- adjustable assumptions persisted to localStorage ----
  const [includePipeline, setIncludePipeline] = useState<boolean>(() => localStorage.getItem("cf.pipeline") !== "0");
  const [includePayroll, setIncludePayroll] = useState<boolean>(() => localStorage.getItem("cf.payroll") !== "0");
  const [monthlyOverheads, setMonthlyOverheads] = useState<number>(() => Number(localStorage.getItem("cf.overheads") ?? 0));
  const [pipelineConvertPct, setPipelineConvertPct] = useState<number>(() => Number(localStorage.getItem("cf.pipelinePct") ?? 80));

  useEffect(() => { localStorage.setItem("cf.pipeline", includePipeline ? "1" : "0"); }, [includePipeline]);
  useEffect(() => { localStorage.setItem("cf.payroll", includePayroll ? "1" : "0"); }, [includePayroll]);
  useEffect(() => { localStorage.setItem("cf.overheads", String(monthlyOverheads)); }, [monthlyOverheads]);
  useEffect(() => { localStorage.setItem("cf.pipelinePct", String(pipelineConvertPct)); }, [pipelineConvertPct]);

  const [drill, setDrill] = useState<AnalyticsFilterValue>(emptyFilters);

  const { data, isLoading } = useQuery({
    queryKey: ["cashflow-data"],
    enabled: allowed,
    queryFn: async () => {
      const today = new Date();
      const horizon = new Date(today.getTime() + HORIZON_WEEKS * 7 * 86400000);
      const todayStr = today.toISOString().slice(0, 10);
      const horizonStr = horizon.toISOString().slice(0, 10);

      const [ar, ap, banks, raPipeline, openPOs, lastPayroll, activeEmps] = await Promise.all([
        supabase.from("gst_invoices").select("total,paid_amount,due_date,invoice_date,project_id").gte("due_date", todayStr).lte("due_date", horizonStr).neq("status", "paid").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,due_date,status,invoice_date,po_id,purchase_orders(project_id)").gte("due_date", todayStr).lte("due_date", horizonStr).neq("status", "paid"),
        supabase.from("bank_accounts").select("opening_balance").limit(50),
        supabase.from("ra_bills").select("net_payable,gross_value,amount,bill_date,project_id").eq("status", "approved").is("invoice_id", null),
        supabase.from("purchase_orders").select("grand_total,total_amount,delivery_date,po_date,project_id").in("status", ["approved", "sent", "partial"]),
        supabase.from("payroll_runs").select("total_net,period_year,period_month,status").order("period_year", { ascending: false }).order("period_month", { ascending: false }).limit(1),
        supabase.from("employees").select("ctc_annual,department").eq("employment_status", "active"),
      ]);

      return { ar: ar.data || [], ap: ap.data || [], banks: banks.data || [], raPipeline: raPipeline.data || [], openPOs: openPOs.data || [], lastPayroll: (lastPayroll.data?.[0] as any) || null, activeEmps: activeEmps.data || [] };
    },
  });

  const { rows, opening, payrollMonthly } = useMemo(() => {
    if (!data) return { rows: [] as Row[], opening: 0, payrollMonthly: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const opening = data.banks.reduce((s, b: any) => s + Number(b.opening_balance ?? 0), 0);

    // Drill-down filters
    const projectId = drill.projectId;
    const department = drill.department;
    const fromMs = drill.from ? new Date(drill.from.getFullYear(), drill.from.getMonth(), drill.from.getDate()).getTime() : null;
    const toMs = drill.to ? new Date(drill.to.getFullYear(), drill.to.getMonth(), drill.to.getDate(), 23, 59, 59).getTime() : null;

    const matchesProject = (pid: string | null | undefined) => projectId === "all" || pid === projectId;

    // Estimate monthly payroll: prefer last run total_net, fallback to sum(ctc/12)
    // When a department filter is active OR no run yet, use ctc-based estimate (department-aware)
    const empsFiltered = department === "all" ? data.activeEmps : data.activeEmps.filter((e: any) => e.department === department);
    const fromRun = (department === "all" && data.lastPayroll) ? Number(data.lastPayroll.total_net || 0) : 0;
    const fromCtc = empsFiltered.reduce((s: number, e: any) => s + Number(e.ctc_annual || 0), 0) / 12;
    const payrollMonthly = fromRun > 0 ? fromRun : fromCtc;

    const buckets: Record<string, Row> = {};
    for (let i = 0; i < HORIZON_WEEKS; i++) {
      const d = new Date(today.getTime() + i * 7 * 86400000);
      const k = weekStartISO(d);
      buckets[k] = {
        week: `W${i + 1}`, weekStart: k,
        invoicedIn: 0, pipelineIn: 0, invoicedOut: 0, pipelineOut: 0,
        payrollOut: 0, overheadsOut: 0,
        inflow: 0, outflow: 0, net: 0, cumulative: 0,
      };
    }
    const keys = Object.keys(buckets).sort();
    const ensure = (date: string) => {
      const t = new Date(date).getTime();
      if (fromMs && t < fromMs) return null;
      if (toMs && t > toMs) return null;
      const k = weekStartISO(new Date(date));
      return buckets[k] || null;
    };

    // 1) Invoiced AR/AP by due_date
    data.ar.forEach((r: any) => {
      if (!matchesProject(r.project_id)) return;
      const b = ensure(r.due_date); if (!b) return;
      b.invoicedIn += Number(r.total || 0) - Number(r.paid_amount || 0);
    });
    data.ap.forEach((r: any) => {
      if (!matchesProject(r.purchase_orders?.project_id)) return;
      const b = ensure(r.due_date); if (!b) return;
      b.invoicedOut += Number(r.total_amount || 0);
    });

    // 2) Committed pipeline (RA bills approved/awaiting invoicing — assume 30d to cash)
    if (includePipeline) {
      const factor = Math.max(0, Math.min(1, pipelineConvertPct / 100));
      data.raPipeline.forEach((r: any) => {
        if (!matchesProject(r.project_id)) return;
        const base = r.bill_date ? new Date(r.bill_date) : new Date();
        const expected = new Date(base.getTime() + 30 * 86400000);
        const b = ensure(expected.toISOString().slice(0, 10));
        if (b) b.pipelineIn += Number(r.net_payable ?? r.gross_value ?? r.amount ?? 0) * factor;
      });
      // Open POs (approved/sent/partial) — assume payment on delivery_date or 21d after po_date
      data.openPOs.forEach((r: any) => {
        if (!matchesProject(r.project_id)) return;
        const date = r.delivery_date || (r.po_date ? new Date(new Date(r.po_date).getTime() + 21 * 86400000).toISOString().slice(0, 10) : null);
        if (!date) return;
        const b = ensure(date);
        if (b) b.pipelineOut += Number(r.grand_total ?? r.total_amount ?? 0) * factor;
      });
    }

    // 3) Recurring monthly payroll & overheads — spread to the 4th week of each calendar month within horizon
    const payDay = 28; // approximate payday
    const overheadDay = 1; // first of the month
    const seenMonths = new Set<string>();
    keys.forEach((k) => {
      const d = new Date(k);
      const monthKey = `${d.getFullYear()}-${d.getMonth()}`;
      if (seenMonths.has(monthKey)) return;
      seenMonths.add(monthKey);
      // payroll
      if (includePayroll && payrollMonthly > 0) {
        const pd = new Date(d.getFullYear(), d.getMonth(), payDay);
        if (pd >= today && pd <= new Date(today.getTime() + HORIZON_WEEKS * 7 * 86400000)) {
          const b = ensure(pd.toISOString().slice(0, 10));
          if (b) b.payrollOut += payrollMonthly;
        }
      }
      // overheads — only when no department filter (overheads are company-wide)
      if (monthlyOverheads > 0 && department === "all") {
        const od = new Date(d.getFullYear(), d.getMonth(), overheadDay);
        const target = od >= today ? od : new Date(d.getFullYear(), d.getMonth() + 1, overheadDay);
        if (target <= new Date(today.getTime() + HORIZON_WEEKS * 7 * 86400000)) {
          const b = ensure(target.toISOString().slice(0, 10));
          if (b) b.overheadsOut += monthlyOverheads;
        }
      }
    });

    // 4) Roll up totals & cumulative
    let cum = opening;
    const rows = keys.map((k) => {
      const b = buckets[k];
      b.inflow = b.invoicedIn + b.pipelineIn;
      b.outflow = b.invoicedOut + b.pipelineOut + b.payrollOut + b.overheadsOut;
      b.net = b.inflow - b.outflow;
      cum += b.net;
      b.cumulative = cum;
      return b;
    });
    return { rows, opening, payrollMonthly };
  }, [data, includePipeline, includePayroll, monthlyOverheads, pipelineConvertPct, drill]);

  if (authLoading) return <div className="text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Checking access…</div>;
  if (!allowed) {
    return (
      <Card>
        <CardContent className="p-10 text-center">
          <Lock className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
          <div className="font-semibold">Restricted</div>
          <div className="text-sm text-muted-foreground mt-1">Cashflow forecasts are visible to admins, project managers, and accounts only.</div>
        </CardContent>
      </Card>
    );
  }
  if (isLoading || !data) return <div className="flex items-center justify-center py-20 text-muted-foreground"><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading cashflow…</div>;

  const totalIn = rows.reduce((s, r) => s + r.inflow, 0);
  const totalOut = rows.reduce((s, r) => s + r.outflow, 0);
  const minCum = rows.reduce((m, r) => Math.min(m, r.cumulative), Infinity);
  

  return (
    <div className="space-y-4">
      <AnalyticsFilters value={drill} onChange={setDrill} />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Opening Bank</div><div className="text-xl font-bold">{fmtCompactINR(opening)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Inflow (90d)</div><div className="text-xl font-bold text-emerald-600">{fmtCompactINR(totalIn)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Outflow (90d)</div><div className="text-xl font-bold text-red-600">{fmtCompactINR(totalOut)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Projected Closing</div><div className={`text-xl font-bold ${opening + totalIn - totalOut < 0 ? "text-red-600" : ""}`}>{fmtCompactINR(opening + totalIn - totalOut)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Lowest Cash Point</div><div className={`text-xl font-bold ${minCum < 0 ? "text-red-600" : "text-emerald-600"}`}>{fmtCompactINR(minCum === Infinity ? 0 : minCum)}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Sliders className="h-4 w-4" /> Forecast assumptions</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="flex items-center justify-between md:justify-start gap-3">
              <Label htmlFor="pipeline" className="text-sm">Include committed pipeline</Label>
              <Switch id="pipeline" checked={includePipeline} onCheckedChange={setIncludePipeline} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Pipeline conversion %</Label>
              <Input type="number" min={0} max={100} value={pipelineConvertPct} onChange={(e) => setPipelineConvertPct(Number(e.target.value))} disabled={!includePipeline} />
            </div>
            <div className="flex items-center justify-between md:justify-start gap-3">
              <Label htmlFor="payroll" className="text-sm">
                Include payroll
                <span className="block text-[11px] text-muted-foreground">Est. {fmtCompactINR(payrollMonthly)}/mo</span>
              </Label>
              <Switch id="payroll" checked={includePayroll} onCheckedChange={setIncludePayroll} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Monthly overheads (₹)</Label>
              <Input type="number" min={0} value={monthlyOverheads} onChange={(e) => setMonthlyOverheads(Number(e.target.value))} placeholder="Rent, utilities, admin…" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Cashflow Trend (Inflow vs Outflow with cumulative bank position)</CardTitle></CardHeader>
        <CardContent>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => fmtCompactINR(Number(v))} tick={{ fontSize: 12 }} width={70} />
                <Tooltip
                  formatter={(v: any, n: any) => [fmtCompactINR(Number(v)), n]}
                  labelFormatter={(l, p: any) => `${l} · ${p?.[0]?.payload?.weekStart ?? ""}`}
                  contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={0} stroke="hsl(var(--border))" />
                <Bar dataKey="inflow" name="Inflow" fill="hsl(142 70% 45%)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="outflow" name="Outflow" fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} />
                <Line type="monotone" dataKey="cumulative" name="Cumulative cash" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <CardTitle>Weekly Cashflow Forecast (Next 90 days)</CardTitle>
          <Button variant="outline" size="sm" onClick={() => exportCsv(rows)}>
            <Download className="h-4 w-4 mr-1" /> Export CSV
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Week</TableHead>
                <TableHead>Starting</TableHead>
                <TableHead className="text-right">Invoiced In</TableHead>
                <TableHead className="text-right">Pipeline In</TableHead>
                <TableHead className="text-right">Invoiced Out</TableHead>
                <TableHead className="text-right">Pipeline Out</TableHead>
                <TableHead className="text-right">Payroll</TableHead>
                <TableHead className="text-right">Overheads</TableHead>
                <TableHead className="text-right">Net</TableHead>
                <TableHead className="text-right">Cumulative</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.weekStart} className={r.cumulative < 0 ? "bg-red-500/5" : ""}>
                  <TableCell className="font-medium">{r.week}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{r.weekStart}</TableCell>
                  <TableCell className="text-right text-emerald-600 tabular-nums">{r.invoicedIn ? fmtCompactINR(r.invoicedIn) : "—"}</TableCell>
                  <TableCell className="text-right text-emerald-600/70 tabular-nums">{r.pipelineIn ? fmtCompactINR(r.pipelineIn) : "—"}</TableCell>
                  <TableCell className="text-right text-red-600 tabular-nums">{r.invoicedOut ? fmtCompactINR(r.invoicedOut) : "—"}</TableCell>
                  <TableCell className="text-right text-red-600/70 tabular-nums">{r.pipelineOut ? fmtCompactINR(r.pipelineOut) : "—"}</TableCell>
                  <TableCell className="text-right text-amber-600 tabular-nums">{r.payrollOut ? fmtCompactINR(r.payrollOut) : "—"}</TableCell>
                  <TableCell className="text-right text-amber-600/70 tabular-nums">{r.overheadsOut ? fmtCompactINR(r.overheadsOut) : "—"}</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={r.net >= 0 ? "default" : "destructive"} className="tabular-nums">{fmtCompactINR(r.net)}</Badge>
                  </TableCell>
                  <TableCell className={`text-right font-medium tabular-nums ${r.cumulative < 0 ? "text-red-600" : ""}`}>{fmtCompactINR(r.cumulative)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-[11px] text-muted-foreground mt-3">
            Pipeline assumes RA bills convert ~30 days after approval and POs settle on delivery (or 21 days after issue). Payroll is allocated on the 28th and overheads on the 1st of each month within the horizon.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
