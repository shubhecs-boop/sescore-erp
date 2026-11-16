import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, XAxis, YAxis, Legend, Area, AreaChart } from "recharts";
import { TrendingUp, TrendingDown, Wallet, Receipt, AlertTriangle, Calendar } from "lucide-react";

export const Route = createFileRoute("/_authenticated/finance/board")({ component: BoardPage });

const fmt = (n: number) => {
  const a = Math.abs(n ?? 0);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return `₹${Math.round(n ?? 0).toLocaleString("en-IN")}`;
};

const todayISO = () => new Date().toISOString().slice(0, 10);
const addDaysISO = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.floor((new Date(a).getTime() - new Date(b).getTime()) / 86400000);

function bucket(days: number) {
  if (days <= 0) return "Current";
  if (days <= 30) return "1–30";
  if (days <= 60) return "31–60";
  if (days <= 90) return "61–90";
  return "90+";
}
const BUCKETS = ["Current", "1–30", "31–60", "61–90", "90+"] as const;
const BUCKET_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

function BoardPage() {
  return (
    <>
      <PageHeader title="Board Finance Dashboard" subtitle="Project P&L, aging, cashflow forecast & working-capital insights" />
      <Tabs defaultValue="pnl" className="space-y-4">
        <TabsList>
          <TabsTrigger value="pnl">Project P&amp;L</TabsTrigger>
          <TabsTrigger value="aging">AR / AP Aging</TabsTrigger>
          <TabsTrigger value="forecast">Cashflow Forecast</TabsTrigger>
          <TabsTrigger value="wc">Working Capital</TabsTrigger>
        </TabsList>
        <TabsContent value="pnl"><ProjectPnL /></TabsContent>
        <TabsContent value="aging"><AgingHeatmap /></TabsContent>
        <TabsContent value="forecast"><ForecastTab /></TabsContent>
        <TabsContent value="wc"><WorkingCapitalTab /></TabsContent>
      </Tabs>
    </>
  );
}

/* ---------------- Project P&L ---------------- */

function ProjectPnL() {
  const { data, isLoading } = useQuery({
    queryKey: ["board-pnl"],
    queryFn: async () => {
      const [projects, invoices, pos, vinv] = await Promise.all([
        supabase.from("projects").select("id,name,project_code,contract_value,status"),
        supabase.from("gst_invoices").select("project_id,total,paid_amount,status"),
        supabase.from("purchase_orders").select("id,project_id,grand_total"),
        supabase.from("vendor_invoices").select("po_id,total_amount"),
      ]);
      const poMap = new Map<string, string | null>();
      (pos.data ?? []).forEach((p: any) => poMap.set(p.id, p.project_id));
      const costByProject = new Map<string, number>();
      (vinv.data ?? []).forEach((b: any) => {
        const pid = b.po_id ? poMap.get(b.po_id) : null;
        if (!pid) return;
        costByProject.set(pid, (costByProject.get(pid) ?? 0) + Number(b.total_amount ?? 0));
      });
      const revByProject = new Map<string, number>();
      const collByProject = new Map<string, number>();
      (invoices.data ?? []).forEach((i: any) => {
        if (!i.project_id) return;
        revByProject.set(i.project_id, (revByProject.get(i.project_id) ?? 0) + Number(i.total ?? 0));
        collByProject.set(i.project_id, (collByProject.get(i.project_id) ?? 0) + Number(i.paid_amount ?? 0));
      });
      return (projects.data ?? []).map((p: any) => {
        const revenue = revByProject.get(p.id) ?? 0;
        const cost = costByProject.get(p.id) ?? 0;
        const margin = revenue - cost;
        const marginPct = revenue > 0 ? (margin / revenue) * 100 : 0;
        const collected = collByProject.get(p.id) ?? 0;
        const contract = Number(p.contract_value ?? 0);
        return { ...p, revenue, cost, margin, marginPct, collected, contract, billedPct: contract > 0 ? (revenue / contract) * 100 : 0 };
      }).sort((a, b) => b.revenue - a.revenue);
    },
  });

  const totals = (data ?? []).reduce((acc, r) => ({
    revenue: acc.revenue + r.revenue, cost: acc.cost + r.cost, margin: acc.margin + r.margin,
    contract: acc.contract + r.contract, collected: acc.collected + r.collected,
  }), { revenue: 0, cost: 0, margin: 0, contract: 0, collected: 0 });
  const blendedMargin = totals.revenue > 0 ? (totals.margin / totals.revenue) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-5">
        <KPI title="Order Book" value={fmt(totals.contract)} icon={<Receipt className="h-4 w-4" />} />
        <KPI title="Revenue Billed" value={fmt(totals.revenue)} icon={<TrendingUp className="h-4 w-4" />} />
        <KPI title="Direct Cost" value={fmt(totals.cost)} icon={<TrendingDown className="h-4 w-4" />} />
        <KPI title="Gross Margin" value={fmt(totals.margin)} sub={`${blendedMargin.toFixed(1)}% blended`} />
        <KPI title="Collected" value={fmt(totals.collected)} sub={`${totals.revenue ? ((totals.collected / totals.revenue) * 100).toFixed(0) : 0}% of billed`} />
      </div>

      <Card>
        <CardHeader><CardTitle>Margin by Project (top 10)</CardTitle></CardHeader>
        <CardContent>
          <ChartContainer config={{ revenue: { label: "Revenue", color: "hsl(var(--chart-1))" }, cost: { label: "Cost", color: "hsl(var(--chart-2))" }, margin: { label: "Margin", color: "hsl(var(--chart-3))" } }} className="h-[320px] w-full">
            <BarChart data={(data ?? []).slice(0, 10).map((r) => ({ name: r.project_code ?? r.name?.slice(0, 14), revenue: r.revenue, cost: r.cost, margin: r.margin }))}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis tickFormatter={(v) => fmt(Number(v))} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Legend />
              <Bar dataKey="revenue" fill="var(--color-revenue)" />
              <Bar dataKey="cost" fill="var(--color-cost)" />
              <Bar dataKey="margin" fill="var(--color-margin)" />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Project P&amp;L Detail</CardTitle></CardHeader>
        <CardContent className="overflow-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Project</TableHead><TableHead>Status</TableHead>
              <TableHead className="text-right">Contract</TableHead>
              <TableHead className="text-right">Billed</TableHead>
              <TableHead className="text-right">Collected</TableHead>
              <TableHead className="text-right">Cost</TableHead>
              <TableHead className="text-right">Margin</TableHead>
              <TableHead className="text-right">Margin %</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>}
              {(data ?? []).map((r) => (
                <TableRow key={r.id}>
                  <TableCell><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.project_code}</div></TableCell>
                  <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                  <TableCell className="text-right">{fmt(r.contract)}</TableCell>
                  <TableCell className="text-right">{fmt(r.revenue)}</TableCell>
                  <TableCell className="text-right">{fmt(r.collected)}</TableCell>
                  <TableCell className="text-right">{fmt(r.cost)}</TableCell>
                  <TableCell className={`text-right font-medium ${r.margin < 0 ? "text-destructive" : ""}`}>{fmt(r.margin)}</TableCell>
                  <TableCell className={`text-right ${r.marginPct < 0 ? "text-destructive" : r.marginPct < 10 ? "text-amber-600" : "text-emerald-600"}`}>{r.marginPct.toFixed(1)}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Aging ---------------- */

function AgingHeatmap() {
  const { data } = useQuery({
    queryKey: ["board-aging"],
    queryFn: async () => {
      const [ar, ap] = await Promise.all([
        supabase.from("gst_invoices").select("id,total,paid_amount,due_date,invoice_date,clients(name)").neq("status", "paid").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("id,total_amount,due_date,invoice_date,vendors(name)").neq("status", "paid"),
      ]);
      const t = todayISO();
      const arRows = (ar.data ?? []).map((r: any) => {
        const due = r.due_date ?? r.invoice_date;
        const days = due ? daysBetween(t, due) : 0;
        const out = Number(r.total ?? 0) - Number(r.paid_amount ?? 0);
        return { name: r.clients?.name ?? "—", out, b: bucket(days) };
      }).filter((r) => r.out > 0);
      const apRows = (ap.data ?? []).map((r: any) => {
        const due = r.due_date ?? r.invoice_date;
        const days = due ? daysBetween(t, due) : 0;
        return { name: r.vendors?.name ?? "—", out: Number(r.total_amount ?? 0), b: bucket(days) };
      }).filter((r) => r.out > 0);
      const sumBy = (rows: any[]) => {
        const m: Record<string, number> = {};
        BUCKETS.forEach((b) => (m[b] = 0));
        rows.forEach((r) => (m[r.b] += r.out));
        return m;
      };
      const partyMatrix = (rows: any[]) => {
        const map = new Map<string, Record<string, number>>();
        rows.forEach((r) => {
          if (!map.has(r.name)) {
            const empty: Record<string, number> = { total: 0 };
            BUCKETS.forEach((b) => (empty[b] = 0));
            map.set(r.name, empty);
          }
          const m = map.get(r.name)!;
          m[r.b] += r.out; m.total += r.out;
        });
        return Array.from(map.entries()).map(([name, m]) => ({ name, ...m })).sort((a: any, b: any) => b.total - a.total).slice(0, 10);
      };
      return { ar: sumBy(arRows), ap: sumBy(apRows), arParties: partyMatrix(arRows), apParties: partyMatrix(apRows), arTotal: arRows.reduce((s, r) => s + r.out, 0), apTotal: apRows.reduce((s, r) => s + r.out, 0) };
    },
  });

  const ar = data?.ar ?? {}; const ap = data?.ap ?? {};
  const arData = BUCKETS.map((b) => ({ bucket: b, value: ar[b] ?? 0 }));
  const apData = BUCKETS.map((b) => ({ bucket: b, value: ap[b] ?? 0 }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <KPI title="Total Receivables" value={fmt(data?.arTotal ?? 0)} icon={<TrendingUp className="h-4 w-4" />} />
        <KPI title="Overdue (>0)" value={fmt(BUCKETS.slice(1).reduce((s, b) => s + (ar[b] ?? 0), 0))} sub="AR past due" />
        <KPI title="Total Payables" value={fmt(data?.apTotal ?? 0)} icon={<TrendingDown className="h-4 w-4" />} />
        <KPI title="Net AR-AP" value={fmt((data?.arTotal ?? 0) - (data?.apTotal ?? 0))} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>AR Aging</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={{ value: { label: "Outstanding" } }} className="h-[260px] w-full">
              <BarChart data={arData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="bucket" /><YAxis tickFormatter={(v) => fmt(Number(v))} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="value">
                  {arData.map((_, i) => <Cell key={i} fill={BUCKET_COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>AP Aging</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={{ value: { label: "Outstanding" } }} className="h-[260px] w-full">
              <BarChart data={apData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="bucket" /><YAxis tickFormatter={(v) => fmt(Number(v))} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="value">
                  {apData.map((_, i) => <Cell key={i} fill={BUCKET_COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <PartyHeatmap title="Top Customers — AR Heatmap" rows={data?.arParties ?? []} />
        <PartyHeatmap title="Top Vendors — AP Heatmap" rows={data?.apParties ?? []} />
      </div>
    </div>
  );
}

function PartyHeatmap({ title, rows }: { title: string; rows: any[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => BUCKETS.map((b) => r[b] ?? 0)));
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="overflow-auto">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Party</TableHead>
            {BUCKETS.map((b) => <TableHead key={b} className="text-right">{b}</TableHead>)}
            <TableHead className="text-right">Total</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No outstanding</TableCell></TableRow>}
            {rows.map((r) => (
              <TableRow key={r.name}>
                <TableCell className="font-medium">{r.name}</TableCell>
                {BUCKETS.map((b) => {
                  const v = r[b] ?? 0;
                  const intensity = v / max;
                  return (
                    <TableCell key={b} className="text-right" style={{ backgroundColor: v > 0 ? `color-mix(in oklab, hsl(var(--destructive)) ${Math.round(intensity * 60)}%, transparent)` : undefined }}>
                      {v > 0 ? fmt(v) : "—"}
                    </TableCell>
                  );
                })}
                <TableCell className="text-right font-semibold">{fmt(r.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ---------------- Cashflow Forecast ---------------- */

function ForecastTab() {
  const { data } = useQuery({
    queryKey: ["board-forecast"],
    queryFn: async () => {
      const horizon = 90;
      const t = todayISO(); const h = addDaysISO(horizon);
      const [ar, ap, banks, planned] = await Promise.all([
        supabase.from("gst_invoices").select("total,paid_amount,due_date").neq("status", "paid").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,due_date").neq("status", "paid"),
        supabase.from("bank_accounts").select("opening_balance").eq("is_active", true),
        supabase.from("cashflow_entries").select("inflow,outflow,entry_date").gte("entry_date", t).lte("entry_date", h),
      ]);
      const opening = (banks.data ?? []).reduce((s: number, b: any) => s + Number(b.opening_balance ?? 0), 0);

      const weeks: { wk: string; label: string; inflow: number; outflow: number }[] = [];
      const start = new Date(); start.setDate(start.getDate() - start.getDay());
      for (let i = 0; i < 13; i++) {
        const d = new Date(start.getTime() + i * 7 * 86400000);
        weeks.push({ wk: d.toISOString().slice(0, 10), label: `W${i + 1}`, inflow: 0, outflow: 0 });
      }
      const findWeek = (date: string) => {
        const d = new Date(date);
        for (let i = weeks.length - 1; i >= 0; i--) {
          if (new Date(weeks[i].wk).getTime() <= d.getTime()) return weeks[i];
        }
        return weeks[0];
      };
      (ar.data ?? []).forEach((r: any) => {
        if (!r.due_date) return;
        const w = findWeek(r.due_date); const out = Number(r.total ?? 0) - Number(r.paid_amount ?? 0);
        if (out > 0) w.inflow += out;
      });
      (ap.data ?? []).forEach((r: any) => { if (r.due_date) findWeek(r.due_date).outflow += Number(r.total_amount ?? 0); });
      (planned.data ?? []).forEach((r: any) => {
        const w = findWeek(r.entry_date);
        w.inflow += Number(r.inflow ?? 0); w.outflow += Number(r.outflow ?? 0);
      });

      let cum = opening;
      const series = weeks.map((w) => { cum += w.inflow - w.outflow; return { ...w, net: w.inflow - w.outflow, cumulative: cum }; });
      const minPoint = series.reduce((m, s) => (s.cumulative < m.cumulative ? s : m), series[0]);
      return { series, opening, minPoint, totalIn: series.reduce((s, w) => s + w.inflow, 0), totalOut: series.reduce((s, w) => s + w.outflow, 0) };
    },
  });

  const series = data?.series ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <KPI title="Opening Cash" value={fmt(data?.opening ?? 0)} icon={<Wallet className="h-4 w-4" />} />
        <KPI title="Forecast Inflow (13w)" value={fmt(data?.totalIn ?? 0)} />
        <KPI title="Forecast Outflow (13w)" value={fmt(data?.totalOut ?? 0)} />
        <KPI title="Lowest Cash Point" value={fmt(data?.minPoint?.cumulative ?? 0)} sub={data?.minPoint?.label} icon={(data?.minPoint?.cumulative ?? 0) < 0 ? <AlertTriangle className="h-4 w-4 text-destructive" /> : undefined} />
      </div>
      <Card>
        <CardHeader><CardTitle>13-Week Cumulative Cash Position</CardTitle></CardHeader>
        <CardContent>
          <ChartContainer config={{ cumulative: { label: "Cum. Cash", color: "hsl(var(--chart-1))" }, inflow: { label: "Inflow", color: "hsl(var(--chart-2))" }, outflow: { label: "Outflow", color: "hsl(var(--chart-3))" } }} className="h-[320px] w-full">
            <AreaChart data={series}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" /><YAxis tickFormatter={(v) => fmt(Number(v))} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Legend />
              <Area type="monotone" dataKey="cumulative" stroke="var(--color-cumulative)" fill="var(--color-cumulative)" fillOpacity={0.2} />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Weekly Inflow vs Outflow</CardTitle></CardHeader>
        <CardContent>
          <ChartContainer config={{ inflow: { label: "Inflow", color: "hsl(var(--chart-2))" }, outflow: { label: "Outflow", color: "hsl(var(--chart-3))" } }} className="h-[300px] w-full">
            <BarChart data={series}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" /><YAxis tickFormatter={(v) => fmt(Number(v))} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Legend />
              <Bar dataKey="inflow" fill="var(--color-inflow)" />
              <Bar dataKey="outflow" fill="var(--color-outflow)" />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Weekly Detail</CardTitle></CardHeader>
        <CardContent className="overflow-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Week</TableHead><TableHead>Starting</TableHead><TableHead className="text-right">Inflow</TableHead><TableHead className="text-right">Outflow</TableHead><TableHead className="text-right">Net</TableHead><TableHead className="text-right">Cumulative</TableHead></TableRow></TableHeader>
            <TableBody>
              {series.map((w) => (
                <TableRow key={w.wk}>
                  <TableCell className="font-medium">{w.label}</TableCell>
                  <TableCell>{w.wk}</TableCell>
                  <TableCell className="text-right text-emerald-600">{fmt(w.inflow)}</TableCell>
                  <TableCell className="text-right text-destructive">{fmt(w.outflow)}</TableCell>
                  <TableCell className={`text-right ${w.net < 0 ? "text-destructive" : "text-emerald-600"}`}>{fmt(w.net)}</TableCell>
                  <TableCell className={`text-right font-semibold ${w.cumulative < 0 ? "text-destructive" : ""}`}>{fmt(w.cumulative)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Working Capital ---------------- */

function WorkingCapitalTab() {
  const { data } = useQuery({
    queryKey: ["board-wc"],
    queryFn: async () => {
      const since = addDaysISO(-365);
      const [ar, ap, recs, pays, vinvAll, ginvAll] = await Promise.all([
        supabase.from("gst_invoices").select("total,paid_amount,status").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("total_amount,status"),
        supabase.from("invoice_receipts").select("amount,receipt_date").gte("receipt_date", since),
        supabase.from("bill_payments").select("amount,payment_date").gte("payment_date", since),
        supabase.from("vendor_invoices").select("total_amount,invoice_date").gte("invoice_date", since),
        supabase.from("gst_invoices").select("total,invoice_date").gte("invoice_date", since).neq("status", "cancelled"),
      ]);
      const arOut = (ar.data ?? []).reduce((s: number, r: any) => s + (Number(r.total ?? 0) - Number(r.paid_amount ?? 0)), 0);
      const apOut = (ap.data ?? []).filter((r: any) => r.status !== "paid").reduce((s: number, r: any) => s + Number(r.total_amount ?? 0), 0);
      const sales365 = (ginvAll.data ?? []).reduce((s: number, r: any) => s + Number(r.total ?? 0), 0);
      const purch365 = (vinvAll.data ?? []).reduce((s: number, r: any) => s + Number(r.total_amount ?? 0), 0);
      const dso = sales365 > 0 ? (arOut / sales365) * 365 : 0;
      const dpo = purch365 > 0 ? (apOut / purch365) * 365 : 0;
      const ccc = dso - dpo;
      // monthly receipts vs payments
      const monthly: Record<string, { m: string; receipts: number; payments: number }> = {};
      const ensureM = (d: string) => { const m = d.slice(0, 7); if (!monthly[m]) monthly[m] = { m, receipts: 0, payments: 0 }; return monthly[m]; };
      (recs.data ?? []).forEach((r: any) => { ensureM(r.receipt_date).receipts += Number(r.amount ?? 0); });
      (pays.data ?? []).forEach((r: any) => { ensureM(r.payment_date).payments += Number(r.amount ?? 0); });
      const series = Object.values(monthly).sort((a, b) => a.m.localeCompare(b.m)).slice(-12);
      return { arOut, apOut, dso, dpo, ccc, sales365, purch365, series };
    },
  });

  const composition = [
    { name: "Receivables", value: data?.arOut ?? 0 },
    { name: "Payables", value: data?.apOut ?? 0 },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <KPI title="DSO" value={`${(data?.dso ?? 0).toFixed(0)} days`} sub="Days Sales Outstanding" icon={<Calendar className="h-4 w-4" />} />
        <KPI title="DPO" value={`${(data?.dpo ?? 0).toFixed(0)} days`} sub="Days Payable Outstanding" icon={<Calendar className="h-4 w-4" />} />
        <KPI title="Cash Conversion Cycle" value={`${(data?.ccc ?? 0).toFixed(0)} days`} sub="DSO − DPO" icon={(data?.ccc ?? 0) > 60 ? <AlertTriangle className="h-4 w-4 text-destructive" /> : undefined} />
        <KPI title="Net Working Capital" value={fmt((data?.arOut ?? 0) - (data?.apOut ?? 0))} sub="AR − AP" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Receipts vs Payments (last 12 months)</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={{ receipts: { label: "Receipts", color: "hsl(var(--chart-2))" }, payments: { label: "Payments", color: "hsl(var(--chart-3))" } }} className="h-[300px] w-full">
              <LineChart data={data?.series ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="m" /><YAxis tickFormatter={(v) => fmt(Number(v))} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Legend />
                <Line type="monotone" dataKey="receipts" stroke="var(--color-receipts)" strokeWidth={2} />
                <Line type="monotone" dataKey="payments" stroke="var(--color-payments)" strokeWidth={2} />
              </LineChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Working Capital Composition</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={{ value: { label: "Amount" } }} className="h-[300px] w-full">
              <PieChart>
                <Pie data={composition} dataKey="value" nameKey="name" innerRadius={60} outerRadius={110} label={(e: any) => `${e.name}: ${fmt(e.value)}`}>
                  {composition.map((_, i) => <Cell key={i} fill={BUCKET_COLORS[i]} />)}
                </Pie>
                <ChartTooltip content={<ChartTooltipContent />} />
              </PieChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Annual Throughput</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3 text-sm">
            <div><div className="text-muted-foreground">Sales (last 365d)</div><div className="text-2xl font-semibold">{fmt(data?.sales365 ?? 0)}</div></div>
            <div><div className="text-muted-foreground">Purchases (last 365d)</div><div className="text-2xl font-semibold">{fmt(data?.purch365 ?? 0)}</div></div>
            <div><div className="text-muted-foreground">Indicative Gross Margin</div><div className="text-2xl font-semibold">{fmt((data?.sales365 ?? 0) - (data?.purch365 ?? 0))}</div></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- shared ---------------- */

function KPI({ title, value, sub, icon }: { title: string; value: string; sub?: string; icon?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between text-xs text-muted-foreground">{title}{icon}</div>
        <div className="text-2xl font-semibold mt-1">{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  );
}
