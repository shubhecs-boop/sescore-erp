import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/leave/report")({
  component: withRoleGate("/hrms/leave/report", LeaveReportPage),
});

const TYPES = ["casual", "sick", "earned", "unpaid", "comp_off", "maternity", "paternity"] as const;
type LeaveType = typeof TYPES[number];
const STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;

function LeaveReportPage() {
  const { roles, user } = useAuth();
  const isPriv = roles.some((r) => ["super_admin", "admin", "hr", "project_manager"].includes(r));

  const [employees, setEmployees] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [year, setYear] = useState<number | "all">(new Date().getFullYear());
  const [status, setStatus] = useState<string>("approved");
  const [empFilter, setEmpFilter] = useState<string>("all");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: e } = await supabase
        .from("employees")
        .select("id,full_name,employee_code,department,user_id")
        .order("full_name");
      setEmployees(e ?? []);

      const mine = (e ?? []).find((x) => x.user_id === user?.id);
      let q = supabase.from("leave_requests").select("*");
      if (!isPriv) q = q.eq("employee_id", mine?.id ?? "");
      const { data: r } = await q;
      setRequests(r ?? []);
      setLoading(false);
    })();
  }, [user, isPriv]);

  const years = useMemo(() => {
    const set = new Set<number>();
    requests.forEach((r) => set.add(new Date(r.start_date).getFullYear()));
    return Array.from(set).sort((a, b) => b - a);
  }, [requests]);

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (year !== "all" && new Date(r.start_date).getFullYear() !== year) return false;
      if (empFilter !== "all" && r.employee_id !== empFilter) return false;
      return true;
    });
  }, [requests, year, status, empFilter]);

  const rows = useMemo(() => {
    // group by employee_id + year
    const map = new Map<string, { employee_id: string; year: number; totals: Record<string, number>; total: number; count: number }>();
    for (const r of filtered) {
      const yr = new Date(r.start_date).getFullYear();
      const key = `${r.employee_id}::${yr}`;
      const days = Number(r.total_days) || 0;
      const cur = map.get(key) ?? { employee_id: r.employee_id, year: yr, totals: {} as Record<string, number>, total: 0, count: 0 };
      cur.totals[r.leave_type] = (cur.totals[r.leave_type] ?? 0) + days;
      cur.total += days;
      cur.count += 1;
      map.set(key, cur);
    }
    const empName = (id: string) => {
      const e = employees.find((x) => x.id === id);
      return e ? `${e.full_name}${e.employee_code ? ` (${e.employee_code})` : ""}` : id;
    };
    return Array.from(map.values())
      .map((r) => ({ ...r, name: empName(r.employee_id) }))
      .sort((a, b) => a.name.localeCompare(b.name) || b.year - a.year);
  }, [filtered, employees]);

  const grandTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    let total = 0;
    let count = 0;
    for (const r of rows) {
      for (const t of TYPES) totals[t] = (totals[t] ?? 0) + (r.totals[t] ?? 0);
      total += r.total;
      count += r.count;
    }
    return { totals, total, count };
  }, [rows]);

  function exportCsv() {
    const header = ["Employee", "Year", ...TYPES, "Total Days", "Requests"];
    const lines = [header.join(",")];
    for (const r of rows) {
      lines.push([
        `"${r.name.replace(/"/g, '""')}"`,
        r.year,
        ...TYPES.map((t) => r.totals[t] ?? 0),
        r.total,
        r.count,
      ].join(","));
    }
    lines.push(["TOTAL", "", ...TYPES.map((t) => grandTotals.totals[t] ?? 0), grandTotals.total, grandTotals.count].join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leave-report-${year}-${status}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">Leave Report</h1>
          <p className="text-sm text-muted-foreground">Totals by leave type and year per employee.</p>
        </div>
        <Button onClick={exportCsv} disabled={!rows.length}>
          <Download className="w-4 h-4 mr-2" /> Export CSV
        </Button>
      </div>

      <Card className="p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-xs text-muted-foreground block mb-1">Year</label>
          <select
            className="border rounded px-2 py-1 bg-background"
            value={year === "all" ? "all" : String(year)}
            onChange={(e) => setYear(e.target.value === "all" ? "all" : Number(e.target.value))}
          >
            <option value="all">All years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-muted-foreground block mb-1">Status</label>
          <select className="border rounded px-2 py-1 bg-background" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {isPriv && (
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Employee</label>
            <select className="border rounded px-2 py-1 bg-background" value={empFilter} onChange={(e) => setEmpFilter(e.target.value)}>
              <option value="all">All employees</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
          </div>
        )}
        <div className="ml-auto text-sm text-muted-foreground">
          <Badge variant="secondary">{rows.length} rows</Badge>
        </div>
      </Card>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-3">Employee</th>
              <th className="p-3">Year</th>
              {TYPES.map((t) => <th key={t} className="p-3 text-right capitalize">{t.replace("_", " ")}</th>)}
              <th className="p-3 text-right">Total Days</th>
              <th className="p-3 text-right">Requests</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={TYPES.length + 4} className="p-6 text-center text-muted-foreground">Loading…</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={TYPES.length + 4} className="p-6 text-center text-muted-foreground">No leave records for the selected filters.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={`${r.employee_id}-${r.year}`} className="border-t hover:bg-muted/30">
                <td className="p-3 font-medium">{r.name}</td>
                <td className="p-3">{r.year}</td>
                {TYPES.map((t) => (
                  <td key={t} className="p-3 text-right tabular-nums">{r.totals[t] ? r.totals[t] : <span className="text-muted-foreground">—</span>}</td>
                ))}
                <td className="p-3 text-right tabular-nums font-semibold">{r.total}</td>
                <td className="p-3 text-right tabular-nums">{r.count}</td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="border-t bg-muted/30 font-semibold">
                <td className="p-3">Total</td>
                <td className="p-3" />
                {TYPES.map((t) => (
                  <td key={t} className="p-3 text-right tabular-nums">{grandTotals.totals[t] ?? 0}</td>
                ))}
                <td className="p-3 text-right tabular-nums">{grandTotals.total}</td>
                <td className="p-3 text-right tabular-nums">{grandTotals.count}</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
