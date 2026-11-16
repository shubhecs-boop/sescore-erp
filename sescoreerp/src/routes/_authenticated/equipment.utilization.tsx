import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/equipment/utilization")({ component: UtilizationPage });

function fmtINR(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function UtilizationPage() {
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const sinceDate = since.slice(0, 10);
      const [{ data: eq }, { data: brk }, { data: fuel }] = await Promise.all([
        supabase.from("equipment").select("id,code,name,current_status,hour_meter_reading").neq("current_status", "retired"),
        supabase.from("equipment_breakdowns").select("equipment_id,downtime_hours,resolved_at,reported_at").gte("reported_at", since),
        supabase.from("equipment_fuel_logs").select("equipment_id,litres,amount").gte("log_date", sinceDate),
      ]);

      const stats = (eq || []).map((e: any) => {
        const downs = (brk || []).filter((b: any) => b.equipment_id === e.id);
        const downtime = downs.reduce((s: number, b: any) => s + Number(b.downtime_hours || 0), 0);
        const fuels = (fuel || []).filter((f: any) => f.equipment_id === e.id);
        const litres = fuels.reduce((s: number, f: any) => s + Number(f.litres || 0), 0);
        const cost = fuels.reduce((s: number, f: any) => s + Number(f.amount || 0), 0);
        // Approximate working hours: assume 30 days * 8 hrs - downtime
        const totalAvail = 30 * 8;
        const working = Math.max(0, totalAvail - downtime);
        const utilization = Math.round((working / totalAvail) * 100);
        const mtbf = downs.length > 0 ? (working / downs.length).toFixed(1) : "—";
        const mttr = downs.length > 0 ? (downtime / downs.length).toFixed(1) : "—";
        return { ...e, downtime, litres, cost, utilization, mtbf, mttr, breakdowns: downs.length };
      });
      stats.sort((a, b) => b.utilization - a.utilization);
      setRows(stats);
    })();
  }, []);

  const avgUtil = rows.length > 0 ? Math.round(rows.reduce((s, r) => s + r.utilization, 0) / rows.length) : 0;
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const totalDown = rows.reduce((s, r) => s + r.downtime, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Active equipment</div><div className="text-xl font-bold">{rows.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Avg utilization (30d)</div><div className="text-xl font-bold">{avgUtil}%</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total downtime</div><div className="text-xl font-bold">{totalDown.toFixed(1)}h</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Fuel cost (30d)</div><div className="text-xl font-bold">{fmtINR(totalCost)}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Equipment utilization (last 30 days)</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Equipment</TableHead><TableHead>Status</TableHead>
                <TableHead className="text-right">Util %</TableHead>
                <TableHead className="text-right">Downtime</TableHead>
                <TableHead className="text-right">Breakdowns</TableHead>
                <TableHead className="text-right">MTBF</TableHead>
                <TableHead className="text-right">MTTR</TableHead>
                <TableHead className="text-right">Litres</TableHead>
                <TableHead className="text-right">Fuel cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.code}</div></TableCell>
                  <TableCell><Badge variant="outline">{r.current_status}</Badge></TableCell>
                  <TableCell className="text-right">
                    <span className={r.utilization < 50 ? "text-red-600 font-semibold" : r.utilization < 75 ? "text-amber-600" : "text-emerald-600 font-semibold"}>{r.utilization}%</span>
                  </TableCell>
                  <TableCell className="text-right">{r.downtime.toFixed(1)}h</TableCell>
                  <TableCell className="text-right">{r.breakdowns}</TableCell>
                  <TableCell className="text-right text-xs">{r.mtbf}</TableCell>
                  <TableCell className="text-right text-xs">{r.mttr}</TableCell>
                  <TableCell className="text-right">{r.litres.toFixed(1)}</TableCell>
                  <TableCell className="text-right">{fmtINR(r.cost)}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-6">No equipment yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
