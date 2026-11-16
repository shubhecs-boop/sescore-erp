import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loader2, MapPin, Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ExportMenu } from "@/components/export-menu";
import { exportAttendanceRegister } from "@/lib/exporters/registers";

export const Route = createFileRoute("/_authenticated/hrms/team-attendance")({
  component: withRoleGate("/hrms/team-attendance", TeamAttendancePage),
});

interface Row {
  employee_id: string;
  employee_code: string;
  full_name: string;
  department: string | null;
  check_in: string | null;
  check_out: string | null;
  total_hours: number | null;
  status: string | null;
  check_in_address: string | null;
  site_name: string | null;
}

function fmtTime(t: string | null) {
  return t ? new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
}

function TeamAttendancePage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    setLoading(true);
    const { data: emps } = await supabase.from("employees")
      .select("id, employee_code, full_name, department, employment_status").eq("employment_status", "active").order("full_name");
    const empList = emps ?? [];
    const ids = empList.map((e) => e.id);
    let attMap = new Map<string, any>();
    if (ids.length) {
      const { data: att } = await supabase.from("attendance")
        .select("employee_id, check_in, check_out, total_hours, status, check_in_address, site_id")
        .in("employee_id", ids).eq("attendance_date", date);
      const siteIds = Array.from(new Set((att ?? []).map((a) => a.site_id).filter(Boolean))) as string[];
      const sitesMap = new Map<string, string>();
      if (siteIds.length) {
        const { data: ss } = await supabase.from("sites").select("id, name").in("id", siteIds);
        (ss ?? []).forEach((s) => sitesMap.set(s.id, s.name));
      }
      (att ?? []).forEach((a) => attMap.set(a.employee_id, { ...a, site_name: a.site_id ? sitesMap.get(a.site_id) ?? null : null }));
    }
    const merged: Row[] = empList.map((e) => {
      const a = attMap.get(e.id);
      return {
        employee_id: e.id, employee_code: e.employee_code, full_name: e.full_name, department: e.department ?? null,
        check_in: a?.check_in ?? null, check_out: a?.check_out ?? null,
        total_hours: a?.total_hours ?? null, status: a?.status ?? null,
        check_in_address: a?.check_in_address ?? null, site_name: a?.site_name ?? null,
      };
    });
    setRows(merged); setLoading(false);
  };
  useEffect(() => { load(); }, [date]);

  const filtered = rows.filter((r) => {
    if (!q) return true;
    const s = q.toLowerCase();
    return r.full_name.toLowerCase().includes(s) || r.employee_code.toLowerCase().includes(s) || (r.department ?? "").toLowerCase().includes(s);
  });

  const statusBadge = (r: Row) => {
    if (r.check_out) return <Badge variant="secondary" className="bg-slate-100 text-slate-700">Done</Badge>;
    if (r.check_in) return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">On shift</Badge>;
    return <Badge variant="outline">Absent</Badge>;
  };

  const stats = {
    total: rows.length,
    present: rows.filter((r) => r.check_in).length,
    onShift: rows.filter((r) => r.check_in && !r.check_out).length,
    absent: rows.filter((r) => !r.check_in).length,
  };

  return (
    <ListPageShell title="Team Attendance" subtitle="Today's roster across all active employees.">
      <div className="grid gap-3 sm:grid-cols-4 mb-4">
        {[
          { l: "Total", v: stats.total },
          { l: "Present", v: stats.present, c: "text-emerald-600" },
          { l: "On shift", v: stats.onShift, c: "text-blue-600" },
          { l: "Absent", v: stats.absent, c: "text-rose-600" },
        ].map((s) => (
          <Card key={s.l}><CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">{s.l}</p>
            <p className={`text-2xl font-bold mt-1 ${s.c ?? ""}`}>{s.v}</p>
          </CardContent></Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search name, code, dept…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="sm:w-44" />
        <ExportMenu
          label="Register"
          onPdf={() => {
            const d = new Date(date); const from = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
            return exportAttendanceRegister({ from, to: date }, "pdf");
          }}
          onExcel={() => {
            const d = new Date(date); const from = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
            return exportAttendanceRegister({ from, to: date }, "excel");
          }}
        />
      </div>

      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : filtered.length === 0 ? <EmptyState title="No matches" description="Try a different search or date." />
        : (
          <Card><CardContent className="p-0">
            <div className="divide-y">
              {filtered.map((r) => (
                <div key={r.employee_id} className="p-4 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{r.full_name} <span className="text-xs text-muted-foreground">· {r.employee_code}</span></p>
                    <p className="text-xs text-muted-foreground">{r.department ?? "—"}</p>
                    {(r.site_name || r.check_in_address) && (
                      <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3" /> {r.site_name ?? r.check_in_address}
                      </p>
                    )}
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="text-sm tabular-nums">{fmtTime(r.check_in)} → {fmtTime(r.check_out)}</p>
                    <p className="text-xs text-muted-foreground">{r.total_hours ? `${r.total_hours} hrs` : "—"}</p>
                  </div>
                  {statusBadge(r)}
                </div>
              ))}
            </div>
          </CardContent></Card>
        )}
    </ListPageShell>
  );
}
