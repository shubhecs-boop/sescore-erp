import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, Minus, Download, Fuel } from "lucide-react";

export const Route = createFileRoute("/_authenticated/equipment/fuel-variance")({ component: FuelVariancePage });

type Log = {
  equipment_id: string;
  log_date: string;
  litres: number;
  amount: number | null;
  rate: number | null;
  hour_meter: number | null;
};

type Eq = { id: string; code: string; name: string; category: string };

function startOfWeek(d = new Date()) {
  const x = new Date(d); const day = (x.getDay() + 6) % 7; // Mon=0
  x.setDate(x.getDate() - day); x.setHours(0, 0, 0, 0); return x;
}
function fmtDate(d: Date) { return d.toISOString().slice(0, 10); }
function n(x: number | null | undefined) { return x == null || !isFinite(x) ? 0 : x; }
function pct(curr: number, base: number) {
  if (!base) return curr ? 100 : 0;
  return ((curr - base) / base) * 100;
}

function aggregate(logs: Log[]) {
  let litres = 0, amount = 0, hours = 0;
  // hours = max(hour_meter) - min(hour_meter) within window per equipment is computed outside
  for (const l of logs) {
    litres += n(l.litres);
    amount += n(l.amount) || n(l.litres) * n(l.rate);
  }
  return { litres, amount };
}

function hoursDelta(logs: Log[]) {
  const hm = logs.map((l) => n(l.hour_meter)).filter((x) => x > 0).sort((a, b) => a - b);
  if (hm.length < 2) return 0;
  return hm[hm.length - 1] - hm[0];
}

function FuelVariancePage() {
  const [equipment, setEquipment] = useState<Eq[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const since = new Date(); since.setDate(since.getDate() - 30);
      const [{ data: eq }, { data: fl }] = await Promise.all([
        supabase.from("equipment").select("id,code,name,category").order("code"),
        supabase.from("equipment_fuel_logs")
          .select("equipment_id,log_date,litres,amount,rate,hour_meter")
          .gte("log_date", fmtDate(since))
          .order("log_date", { ascending: true })
          .limit(5000),
      ]);
      setEquipment((eq || []) as Eq[]);
      setLogs((fl || []) as Log[]);
      setLoading(false);
    })();
  }, []);

  const today = fmtDate(new Date());
  const weekStart = fmtDate(startOfWeek());
  const thirtyAgo = fmtDate(new Date(Date.now() - 30 * 86400000));

  // Bucket logs by equipment_id once — avoids O(equipment × logs) scan
  const logsByEq = useMemo(() => {
    const m = new Map<string, Log[]>();
    for (const l of logs) {
      const arr = m.get(l.equipment_id);
      if (arr) arr.push(l); else m.set(l.equipment_id, [l]);
    }
    return m;
  }, [logs]);

  const baseDays = Math.max(1, Math.min(30, Math.round((new Date(weekStart).getTime() - new Date(thirtyAgo).getTime()) / 86400000)));
  const weekDays = Math.max(1, Math.round((Date.now() - new Date(weekStart).getTime()) / 86400000) + 1);

  const rows = useMemo(() => {
    return equipment.map((e) => {
      const all = logsByEq.get(e.id) || [];
      const todayLogs: Log[] = [], weekLogs: Log[] = [], baseLogs: Log[] = [];
      for (const l of all) {
        if (l.log_date === today) todayLogs.push(l);
        if (l.log_date >= weekStart) weekLogs.push(l);
        else if (l.log_date >= thirtyAgo) baseLogs.push(l);
      }

      const tAgg = aggregate(todayLogs);
      const wAgg = aggregate(weekLogs);
      const bAgg = aggregate(baseLogs);

      const wHours = hoursDelta(weekLogs);
      const bHours = hoursDelta(baseLogs);

      const wLph = wHours > 0 ? wAgg.litres / wHours : 0;
      const bLph = bHours > 0 ? bAgg.litres / bHours : 0;

      const bDailyLitres = bAgg.litres / baseDays;
      const wDailyLitres = wAgg.litres / weekDays;

      return {
        eq: e,
        today: tAgg, week: wAgg, base: bAgg,
        wLph, bLph, wHours, bHours,
        todayVsBaseDaily: pct(tAgg.litres, bDailyLitres),
        weekDailyVsBase: pct(wDailyLitres, bDailyLitres),
        lphVar: pct(wLph, bLph),
        bDailyLitres, wDailyLitres,
        anyData: all.length > 0,
      };
    });
  }, [equipment, logsByEq, today, weekStart, thirtyAgo, baseDays, weekDays]);

  const filtered = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!f) return rows;
    return rows.filter((r) => r.eq.code.toLowerCase().includes(f) || r.eq.name.toLowerCase().includes(f));
  }, [rows, filter]);

  // Fleet totals
  const fleet = useMemo(() => {
    const t = rows.reduce((a, r) => a + r.today.litres, 0);
    const w = rows.reduce((a, r) => a + r.week.litres, 0);
    const wAmt = rows.reduce((a, r) => a + r.week.amount, 0);
    const b30 = rows.reduce((a, r) => a + r.base.litres, 0);
    const b30Amt = rows.reduce((a, r) => a + r.base.amount, 0);
    return { t, w, wAmt, b30, b30Amt };
  }, [rows]);

  function downloadCsv() {
    const headers = ["Code","Name","Today L","Week L","Week ₹","Base 30d L","Base 30d ₹","Today vs base/day %","Week/day vs base %","Week L/h","Base L/h","L/h variance %"];
    const data = filtered.map((r) => [
      r.eq.code, r.eq.name,
      r.today.litres.toFixed(2), r.week.litres.toFixed(2), r.week.amount.toFixed(0),
      r.base.litres.toFixed(2), r.base.amount.toFixed(0),
      r.todayVsBaseDaily.toFixed(1), r.weekDailyVsBase.toFixed(1),
      r.wLph.toFixed(2), r.bLph.toFixed(2), r.lphVar.toFixed(1),
    ]);
    const csv = [headers, ...data].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `fuel-variance-${today}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  function VarBadge({ v, suffix = "%" }: { v: number; suffix?: string }) {
    if (!isFinite(v) || v === 0) return <Badge variant="secondary"><Minus className="w-3 h-3 mr-1" />0{suffix}</Badge>;
    if (v > 0) return <Badge className="bg-red-500/15 text-red-700" variant="secondary"><ArrowUp className="w-3 h-3 mr-1" />+{v.toFixed(1)}{suffix}</Badge>;
    return <Badge className="bg-emerald-500/15 text-emerald-700" variant="secondary"><ArrowDown className="w-3 h-3 mr-1" />{v.toFixed(1)}{suffix}</Badge>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Fuel className="w-6 h-6" /> Fuel Variance Report</h1>
          <p className="text-sm text-muted-foreground">Today & this week vs previous 30-day baseline · litres, cost, L/h</p>
        </div>
        <div className="flex gap-2">
          <Input placeholder="Filter by code/name" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-56" />
          <Button variant="outline" onClick={downloadCsv}><Download className="w-4 h-4 mr-1" /> Export CSV</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">Today</div>
          <div className="text-2xl font-bold">{fleet.t.toFixed(1)} L</div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">This week</div>
          <div className="text-2xl font-bold">{fleet.w.toFixed(1)} L</div>
          <div className="text-xs text-muted-foreground">₹{fleet.wAmt.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">Prior 30 days</div>
          <div className="text-2xl font-bold">{fleet.b30.toFixed(0)} L</div>
          <div className="text-xs text-muted-foreground">₹{fleet.b30Amt.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground">Avg cost / litre (30d)</div>
          <div className="text-2xl font-bold">₹{fleet.b30 ? (fleet.b30Amt / fleet.b30).toFixed(1) : "—"}</div>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All ({filtered.length})</TabsTrigger>
          <TabsTrigger value="overspend">Overspend (week &gt;+15%)</TabsTrigger>
          <TabsTrigger value="lph">L/h drift (&gt;±20%)</TabsTrigger>
        </TabsList>

        {(["all", "overspend", "lph"] as const).map((tab) => {
          const list = filtered.filter((r) => {
            if (!r.anyData) return tab === "all";
            if (tab === "overspend") return r.weekDailyVsBase > 15;
            if (tab === "lph") return r.bLph > 0 && Math.abs(r.lphVar) > 20;
            return true;
          });
          return (
            <TabsContent key={tab} value={tab}>
              <Card>
                <CardHeader><CardTitle className="text-base">Per equipment</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="text-left p-2">Equipment</th>
                          <th className="text-right p-2">Today L</th>
                          <th className="text-right p-2">Today vs base/day</th>
                          <th className="text-right p-2">Week L</th>
                          <th className="text-right p-2">Week/day vs base</th>
                          <th className="text-right p-2">Week L/h</th>
                          <th className="text-right p-2">Base L/h</th>
                          <th className="text-right p-2">L/h variance</th>
                          <th className="text-right p-2">Week ₹</th>
                          <th className="text-right p-2">Base 30d ₹</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">Loading…</td></tr>}
                        {!loading && list.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">No data</td></tr>}
                        {list.map((r) => (
                          <tr key={r.eq.id} className="border-t hover:bg-accent/30">
                            <td className="p-2">
                              <div className="font-medium">{r.eq.code}</div>
                              <div className="text-xs text-muted-foreground">{r.eq.name}</div>
                            </td>
                            <td className="text-right p-2">{r.today.litres.toFixed(1)}</td>
                            <td className="text-right p-2">{r.bDailyLitres ? <VarBadge v={r.todayVsBaseDaily} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                            <td className="text-right p-2">{r.week.litres.toFixed(1)}</td>
                            <td className="text-right p-2">{r.bDailyLitres ? <VarBadge v={r.weekDailyVsBase} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                            <td className="text-right p-2">{r.wLph ? r.wLph.toFixed(2) : "—"}</td>
                            <td className="text-right p-2">{r.bLph ? r.bLph.toFixed(2) : "—"}</td>
                            <td className="text-right p-2">{r.bLph ? <VarBadge v={r.lphVar} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                            <td className="text-right p-2">₹{r.week.amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</td>
                            <td className="text-right p-2 text-muted-foreground">₹{r.base.amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          );
        })}
      </Tabs>

      <p className="text-xs text-muted-foreground">
        Baseline = fuel logs from {thirtyAgo} to {weekStart}. L/h uses max−min hour-meter readings within each window.
      </p>
    </div>
  );
}
