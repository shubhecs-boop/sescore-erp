import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Users, Clock } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const Route = createFileRoute("/_authenticated/hrms/shifts")({
  component: withRoleGate("/hrms/shifts", ShiftsPage),
});

interface Shift {
  id: string; name: string;
  start_time: string; end_time: string;
  grace_minutes: number; weekly_off_days: number[];
  is_default: boolean;
}
interface Emp { id: string; full_name: string; employee_code: string; }
interface Assignment { id: string; employee_id: string; shift_id: string; effective_from: string; }

const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function ShiftsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [assigns, setAssigns] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const blank: Shift = { id: "", name: "", start_time: "09:00", end_time: "18:00", grace_minutes: 10, weekly_off_days: [0], is_default: false };
  const [form, setForm] = useState<Shift>(blank);
  const [bulkShift, setBulkShift] = useState<string>("");

  const load = async () => {
    setLoading(true);
    const [{ data: s }, { data: e }, { data: a }] = await Promise.all([
      supabase.from("shifts").select("*").order("name"),
      supabase.from("employees").select("id, full_name, employee_code").eq("employment_status","active").order("full_name"),
      supabase.from("employee_shifts").select("*").order("effective_from",{ascending:false}),
    ]);
    setShifts((s ?? []) as Shift[]);
    setEmps((e ?? []) as Emp[]);
    setAssigns((a ?? []) as Assignment[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  // latest assignment per employee
  const currentByEmp = new Map<string, Assignment>();
  for (const a of assigns) if (!currentByEmp.has(a.employee_id)) currentByEmp.set(a.employee_id, a);

  const openNew = () => { setEditing(null); setForm(blank); setOpen(true); };
  const openEdit = (s: Shift) => { setEditing(s); setForm(s); setOpen(true); };
  const save = async () => {
    if (!form.name.trim()) return toast.error("Name required");
    const payload = { name: form.name.trim(), start_time: form.start_time, end_time: form.end_time, grace_minutes: form.grace_minutes, weekly_off_days: form.weekly_off_days, is_default: form.is_default };
    const { error } = editing ? await supabase.from("shifts").update(payload).eq("id", editing.id) : await supabase.from("shifts").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Saved"); setOpen(false); load();
  };

  const assign = async (employeeId: string, shiftId: string) => {
    const { error } = await supabase.from("employee_shifts").insert({ employee_id: employeeId, shift_id: shiftId, effective_from: new Date().toISOString().slice(0,10) });
    if (error) return toast.error(error.message);
    toast.success("Assigned"); load();
  };

  const bulkAssign = async () => {
    if (!bulkShift) return toast.error("Pick a shift");
    const targets = emps.filter((e) => !currentByEmp.has(e.id));
    if (!targets.length) return toast.info("Everyone is already assigned");
    const today = new Date().toISOString().slice(0,10);
    const rows = targets.map((e) => ({ employee_id: e.id, shift_id: bulkShift, effective_from: today }));
    const { error } = await supabase.from("employee_shifts").insert(rows);
    if (error) return toast.error(error.message);
    toast.success(`Assigned ${rows.length} employees`); load();
  };

  return (
    <ListPageShell title="Shifts & Roster" subtitle="Define shift timings, weekly offs, and assign employees. Used to detect late check-ins.">
      <div className="flex justify-end mb-4 gap-2">
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New shift</Button>
      </div>

      {loading ? <Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card>
        : shifts.length === 0 ? <EmptyState icon={Clock} title="No shifts yet" description="Create your first shift template." />
        : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 mb-6">
            {shifts.map((s) => (
              <Card key={s.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{s.name}</p>
                    {s.is_default && <Badge>Default</Badge>}
                  </div>
                  <p className="text-sm">{s.start_time.slice(0,5)} → {s.end_time.slice(0,5)} <span className="text-xs text-muted-foreground">· grace {s.grace_minutes}m</span></p>
                  <p className="text-xs text-muted-foreground">Off: {s.weekly_off_days.map((d) => DAYS[d]).join(", ") || "—"}</p>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {Array.from(currentByEmp.values()).filter((a) => a.shift_id === s.id).length} assigned
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => openEdit(s)}><Pencil className="h-3 w-3 mr-1" /> Edit</Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

      {shifts.length > 0 && (
        <Card className="mb-4">
          <CardContent className="p-4 flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="flex-1">
              <Label className="text-xs">Bulk-assign unassigned employees to</Label>
              <select className="block w-full h-10 rounded-md border bg-background px-3 text-sm" value={bulkShift} onChange={(e) => setBulkShift(e.target.value)}>
                <option value="">— select shift —</option>
                {shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <Button onClick={bulkAssign}>Assign all unassigned</Button>
          </CardContent>
        </Card>
      )}

      <h3 className="text-sm font-semibold mb-2">Roster</h3>
      <Card><CardContent className="p-0">
        <div className="divide-y max-h-[60vh] overflow-auto">
          {emps.map((e) => {
            const a = currentByEmp.get(e.id);
            const sh = a ? shifts.find((s) => s.id === a.shift_id) : null;
            return (
              <div key={e.id} className="p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{e.full_name} <span className="text-xs text-muted-foreground">· {e.employee_code}</span></p>
                  <p className="text-xs text-muted-foreground">{sh ? `${sh.name} · ${sh.start_time.slice(0,5)}–${sh.end_time.slice(0,5)}` : "No shift assigned"}</p>
                </div>
                <select className="h-9 text-xs rounded-md border bg-background px-2" value={a?.shift_id ?? ""} onChange={(ev) => ev.target.value && assign(e.id, ev.target.value)}>
                  <option value="">— assign —</option>
                  {shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      </CardContent></Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Edit shift" : "New shift"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Start</Label><Input type="time" value={form.start_time.slice(0,5)} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
              <div><Label>End</Label><Input type="time" value={form.end_time.slice(0,5)} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></div>
              <div><Label>Grace (min)</Label><Input type="number" value={form.grace_minutes} onChange={(e) => setForm({ ...form, grace_minutes: Number(e.target.value) })} /></div>
            </div>
            <div>
              <Label>Weekly off</Label>
              <div className="flex flex-wrap gap-1 mt-1">
                {DAYS.map((d, i) => (
                  <Button key={i} type="button" size="sm" variant={form.weekly_off_days.includes(i) ? "default" : "outline"}
                    onClick={() => setForm({ ...form, weekly_off_days: form.weekly_off_days.includes(i) ? form.weekly_off_days.filter((x) => x !== i) : [...form.weekly_off_days, i].sort() })}>
                    {d}
                  </Button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
              Default shift for new employees
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageShell>
  );
}
