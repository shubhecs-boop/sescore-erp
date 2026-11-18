import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Download, FileText, Wrench } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export const Route = createFileRoute("/_authenticated/equipment/maintenance-report")({ component: MaintReportPage });

const ALL = "__all__";

type MaintRow = {
  id: string;
  equipment_id: string;
  type: string;
  scheduled_date: string | null;
  performed_date: string | null;
  hours_at_service: number | null;
  cost: number | null;
  vendor_id: string | null;
  description: string | null;
  status: string;
  next_due_date: string | null;
  next_due_hours: number | null;
};

function MaintReportPage() {
  const today = new Date().toISOString().slice(0, 10);
  const ninetyAgo = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);

  const [equipment, setEquipment] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [rows, setRows] = useState<MaintRow[]>([]);
  const [loading, setLoading] = useState(false);

  const [filters, setFilters] = useState({
    equipment_id: ALL,
    project_id: ALL,
    vendor_id: ALL,
    status: ALL,
    type: ALL,
    from: ninetyAgo,
    to: today,
  });

  // Lookups (no assignments here — fetched lazily only when project filter is set)
  useEffect(() => {
    (async () => {
      const [{ data: eq }, { data: vd }, { data: pr }] = await Promise.all([
        supabase.from("equipment").select("id,code,name,category").order("code"),
        supabase.from("vendors").select("id,name").order("name"),
        supabase.from("projects").select("id,code:project_code,name").order("project_code"),
      ]);
      setEquipment(eq || []);
      setVendors(vd || []);
      setProjects(pr || []);
    })();
  }, []);

  async function run() {
    setLoading(true);
    let q = supabase.from("equipment_maintenance").select("*").order("performed_date", { ascending: false, nullsFirst: false });
    if (filters.equipment_id !== ALL) q = q.eq("equipment_id", filters.equipment_id);
    if (filters.vendor_id !== ALL) q = q.eq("vendor_id", filters.vendor_id);
    if (filters.status !== ALL) q = q.eq("status", filters.status);
    if (filters.type !== ALL) q = q.eq("type", filters.type);
    if (filters.from) q = q.or(`performed_date.gte.${filters.from},and(performed_date.is.null,scheduled_date.gte.${filters.from})`);
    if (filters.to) q = q.or(`performed_date.lte.${filters.to},and(performed_date.is.null,scheduled_date.lte.${filters.to})`);
    const { data, error } = await q.limit(2000);
    if (error) { setLoading(false); return; }
    const maintRows = (data || []) as MaintRow[];

    // Only fetch assignments for the equipment that appears in results AND only
    // when the project filter is active or we need labels for the table.
    const eqIds = Array.from(new Set(maintRows.map((r) => r.equipment_id)));
    if (eqIds.length > 0) {
      let aQ = supabase
        .from("equipment_assignments")
        .select("equipment_id,project_id,assigned_from,assigned_to")
        .in("equipment_id", eqIds);
      if (filters.project_id !== ALL) aQ = aQ.eq("project_id", filters.project_id);
      const { data: as } = await aQ;
      setAssignments(as || []);
    } else {
      setAssignments([]);
    }
    setRows(maintRows);
    setLoading(false);
  }
  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const eqMap = useMemo(() => Object.fromEntries(equipment.map((e) => [e.id, e])), [equipment]);
  const vendorMap = useMemo(() => Object.fromEntries(vendors.map((v) => [v.id, v])), [vendors]);
  const projectMap = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p])), [projects]);

  // Bucket assignments by equipment_id once
  const assignmentsByEq = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const a of assignments) {
      const arr = m.get(a.equipment_id);
      if (arr) arr.push(a); else m.set(a.equipment_id, [a]);
    }
    return m;
  }, [assignments]);

  // Project filter applied client-side as a safety net (server-side already narrowed)
  const filtered = useMemo(() => {
    if (filters.project_id === ALL) return rows;
    return rows.filter((r) => {
      const d = r.performed_date || r.scheduled_date;
      if (!d) return false;
      const list = assignmentsByEq.get(r.equipment_id);
      if (!list) return false;
      return list.some((a) =>
        a.project_id === filters.project_id &&
        a.assigned_from <= d &&
        (a.assigned_to == null || a.assigned_to >= d)
      );
    });
  }, [rows, assignmentsByEq, filters.project_id]);

  const stats = useMemo(() => {
    let totalCost = 0, done = 0, overdue = 0;
    for (const r of filtered) {
      totalCost += Number(r.cost) || 0;
      if (r.status === "done") done++;
      else if (r.scheduled_date && r.scheduled_date < today) overdue++;
    }
    return { count: filtered.length, totalCost, done, overdue };
  }, [filtered, today]);

  function projectLabelFor(r: MaintRow) {
    const d = r.performed_date || r.scheduled_date;
    if (!d) return "—";
    const list = assignmentsByEq.get(r.equipment_id);
    if (!list) return "—";
    const a = list.find((x) => x.assigned_from <= d && (x.assigned_to == null || x.assigned_to >= d));
    if (!a?.project_id) return "—";
    const p = projectMap[a.project_id];
    return p ? p.code : "—";
  }

  function buildTableData() {
    const headers = ["Date", "Equipment", "Project", "Type", "Status", "Vendor", "Hours", "Cost (₹)", "Next due", "Description"];
    const data = filtered.map((r) => [
      r.performed_date || r.scheduled_date || "—",
      `${eqMap[r.equipment_id]?.code || ""} ${eqMap[r.equipment_id]?.name || ""}`.trim(),
      projectLabelFor(r),
      r.type,
      r.status,
      r.vendor_id ? vendorMap[r.vendor_id]?.name || "—" : "—",
      r.hours_at_service ?? "",
      r.cost != null ? Number(r.cost).toFixed(0) : "",
      r.next_due_date || (r.next_due_hours != null ? `${r.next_due_hours} h` : ""),
      (r.description || "").slice(0, 120),
    ]);
    return { headers, data };
  }

  function exportCsv() {
    const { headers, data } = buildTableData();
    const csv = [headers, ...data].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `maintenance-${today}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const { headers, data } = buildTableData();
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFontSize(14); doc.text("Equipment Maintenance Report", 40, 40);
    doc.setFontSize(9); doc.setTextColor(100);
    const filt = [
      filters.equipment_id !== ALL ? `Equipment: ${eqMap[filters.equipment_id]?.code}` : null,
      filters.project_id !== ALL ? `Project: ${projectMap[filters.project_id]?.code}` : null,
      filters.vendor_id !== ALL ? `Vendor: ${vendorMap[filters.vendor_id]?.name}` : null,
      filters.status !== ALL ? `Status: ${filters.status}` : null,
      filters.type !== ALL ? `Type: ${filters.type}` : null,
      `Date: ${filters.from || "*"} to ${filters.to || "*"}`,
    ].filter(Boolean).join("  •  ");
    doc.text(filt, 40, 56);
    doc.text(`Records: ${stats.count}  •  Done: ${stats.done}  •  Overdue: ${stats.overdue}  •  Total cost: ₹${stats.totalCost.toLocaleString("en-IN")}`, 40, 70);

    autoTable(doc, {
      startY: 86,
      head: [headers],
      body: data,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [40, 40, 40] },
      columnStyles: { 7: { halign: "right" }, 6: { halign: "right" } },
    });
    doc.save(`maintenance-${today}.pdf`);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Wrench className="w-6 h-6" /> Maintenance History Report</h1>
          <p className="text-sm text-muted-foreground">Filter by equipment, project, date range and vendor — export PDF or CSV</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv}><Download className="w-4 h-4 mr-1" /> CSV</Button>
          <Button onClick={exportPdf}><FileText className="w-4 h-4 mr-1" /> PDF</Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Filters</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <Label>Equipment</Label>
              <Select value={filters.equipment_id} onValueChange={(v) => setFilters((f) => ({ ...f, equipment_id: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All equipment</SelectItem>
                  {equipment.map((e) => <SelectItem key={e.id} value={e.id}>{e.code} — {e.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Project</Label>
              <Select value={filters.project_id} onValueChange={(v) => setFilters((f) => ({ ...f, project_id: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All projects</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} — {p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Vendor</Label>
              <Select value={filters.vendor_id} onValueChange={(v) => setFilters((f) => ({ ...f, vendor_id: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All vendors</SelectItem>
                  {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Type</Label>
              <Select value={filters.type} onValueChange={(v) => setFilters((f) => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All types</SelectItem>
                  <SelectItem value="preventive">Preventive</SelectItem>
                  <SelectItem value="corrective">Corrective</SelectItem>
                  <SelectItem value="overhaul">Overhaul</SelectItem>
                  <SelectItem value="inspection">Inspection</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All statuses</SelectItem>
                  <SelectItem value="planned">Planned</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="done">Done</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>From</Label>
              <Input type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} />
            </div>
            <div>
              <Label>To</Label>
              <Input type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} />
            </div>
            <div className="flex items-end">
              <Button className="w-full" onClick={run} disabled={loading}>{loading ? "Loading…" : "Apply filters"}</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Records</div><div className="text-2xl font-bold">{stats.count}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Completed</div><div className="text-2xl font-bold text-emerald-600">{stats.done}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Overdue</div><div className="text-2xl font-bold text-red-600">{stats.overdue}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total cost</div><div className="text-2xl font-bold">₹{stats.totalCost.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Results</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="text-left p-2">Date</th>
                  <th className="text-left p-2">Equipment</th>
                  <th className="text-left p-2">Project</th>
                  <th className="text-left p-2">Type</th>
                  <th className="text-left p-2">Status</th>
                  <th className="text-left p-2">Vendor</th>
                  <th className="text-right p-2">Hours</th>
                  <th className="text-right p-2">Cost</th>
                  <th className="text-left p-2">Next due</th>
                  <th className="text-left p-2">Description</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">No records</td></tr>}
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t hover:bg-accent/30">
                    <td className="p-2">{r.performed_date || r.scheduled_date || "—"}</td>
                    <td className="p-2">
                      <div className="font-medium">{eqMap[r.equipment_id]?.code}</div>
                      <div className="text-xs text-muted-foreground">{eqMap[r.equipment_id]?.name}</div>
                    </td>
                    <td className="p-2">{projectLabelFor(r)}</td>
                    <td className="p-2 capitalize">{r.type}</td>
                    <td className="p-2"><Badge variant="secondary" className="capitalize">{r.status.replace("_", " ")}</Badge></td>
                    <td className="p-2">{r.vendor_id ? vendorMap[r.vendor_id]?.name : "—"}</td>
                    <td className="p-2 text-right">{r.hours_at_service ?? "—"}</td>
                    <td className="p-2 text-right">{r.cost != null ? `₹${Number(r.cost).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—"}</td>
                    <td className="p-2 text-xs">{r.next_due_date || (r.next_due_hours != null ? `${r.next_due_hours} h` : "—")}</td>
                    <td className="p-2 max-w-md truncate text-xs text-muted-foreground" title={r.description || ""}>{r.description || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
