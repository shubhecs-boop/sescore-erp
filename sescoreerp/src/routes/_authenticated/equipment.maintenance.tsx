import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/equipment/maintenance")({ component: MaintenancePage });

function MaintenancePage() {
  const [items, setItems] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const [{ data }, { data: eq }] = await Promise.all([
      supabase.from("equipment_maintenance").select("*,equipment(code,name,hour_meter_reading)").order("scheduled_date", { ascending: true }).limit(200),
      supabase.from("equipment").select("id,code,name,hour_meter_reading").order("code"),
    ]);
    setItems(data || []);
    setEquipment(eq || []);
  }
  useEffect(() => { load(); }, []);

  const today = new Date().toISOString().slice(0, 10);
  const overdue = items.filter((i) => i.status !== "done" && i.scheduled_date && i.scheduled_date < today);
  const upcoming = items.filter((i) => i.status !== "done" && (!i.scheduled_date || i.scheduled_date >= today));
  const done = items.filter((i) => i.status === "done");

  async function setStatus(id: string, status: string, extras: any = {}) {
    const { error } = await supabase.from("equipment_maintenance").update({ status, ...extras }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(`Marked ${status}`); load(); }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Overdue</div><div className="text-xl font-bold text-red-600">{overdue.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-amber-600 flex items-center gap-1"><Clock className="w-3 h-3" /> Upcoming</div><div className="text-xl font-bold text-amber-600">{upcoming.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Completed</div><div className="text-xl font-bold text-emerald-600">{done.length}</div></CardContent></Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Schedule maintenance</Button>
      </div>

      {[
        { label: "Overdue", list: overdue, tone: "border-red-500/40" },
        { label: "Upcoming", list: upcoming, tone: "" },
        { label: "Completed", list: done.slice(0, 20), tone: "opacity-70" },
      ].map((sec) => (
        <Card key={sec.label} className={sec.tone}>
          <CardHeader><CardTitle className="text-base">{sec.label} ({sec.list.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {sec.list.length === 0 && <div className="text-sm text-muted-foreground">None.</div>}
            {sec.list.map((m: any) => (
              <div key={m.id} className="flex items-center gap-3 p-3 border rounded-md flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{m.equipment?.name} <span className="text-xs text-muted-foreground">({m.equipment?.code})</span></div>
                  <div className="text-xs text-muted-foreground">{m.type} · scheduled {m.scheduled_date || "—"} {m.next_due_hours && `· next due ${m.next_due_hours} hrs`}</div>
                  {m.description && <div className="text-xs mt-1">{m.description}</div>}
                </div>
                <Badge variant={m.status === "done" ? "default" : m.status === "in_progress" ? "secondary" : "outline"}>{m.status}</Badge>
                {m.status === "planned" && <Button size="sm" variant="outline" onClick={() => setStatus(m.id, "in_progress")}>Start</Button>}
                {m.status !== "done" && <Button size="sm" onClick={() => setStatus(m.id, "done", { performed_date: today })}>Mark done</Button>}
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      <ScheduleDrawer open={open} onClose={() => setOpen(false)} equipment={equipment} onSaved={load} />
    </div>
  );
}

function ScheduleDrawer({ open, onClose, equipment, onSaved }: any) {
  const [form, setForm] = useState({
    equipment_id: "", type: "preventive", scheduled_date: new Date().toISOString().slice(0, 10),
    description: "", next_due_hours: "", next_due_date: "", cost: "",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.equipment_id) { toast.error("Equipment required"); return; }
    setSaving(true);
    const { error } = await supabase.from("equipment_maintenance").insert({
      equipment_id: form.equipment_id, type: form.type,
      scheduled_date: form.scheduled_date || null,
      description: form.description || null,
      next_due_hours: form.next_due_hours ? Number(form.next_due_hours) : null,
      next_due_date: form.next_due_date || null,
      cost: form.cost ? Number(form.cost) : null,
      status: "planned",
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Scheduled"); onSaved(); onClose();
    setForm({ equipment_id: "", type: "preventive", scheduled_date: new Date().toISOString().slice(0, 10), description: "", next_due_hours: "", next_due_date: "", cost: "" });
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Schedule maintenance</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Equipment *</Label>
            <Select value={form.equipment_id} onValueChange={(v) => setForm({ ...form, equipment_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{equipment.map((e: any) => <SelectItem key={e.id} value={e.id}>{e.code} — {e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["preventive","repair","inspection"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Scheduled date</Label><Input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} /></div>
          </div>
          <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Next due (hrs)</Label><Input type="number" value={form.next_due_hours} onChange={(e) => setForm({ ...form, next_due_hours: e.target.value })} /></div>
            <div><Label>Next due (date)</Label><Input type="date" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} /></div>
          </div>
          <div><Label>Estimated cost (₹)</Label><Input type="number" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
