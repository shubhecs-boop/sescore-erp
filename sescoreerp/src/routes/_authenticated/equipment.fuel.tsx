import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/equipment/fuel")({ component: FuelPage });

function fmtINR(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function FuelPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));

  async function load() {
    const start = monthFilter + "-01";
    const next = new Date(monthFilter + "-01");
    next.setMonth(next.getMonth() + 1);
    const end = next.toISOString().slice(0, 10);
    const [{ data: logs }, { data: eq }] = await Promise.all([
      supabase.from("equipment_fuel_logs").select("*,equipment(code,name),projects(name)").gte("log_date", start).lt("log_date", end).order("log_date", { ascending: false }),
      supabase.from("equipment").select("id,code,name").order("code"),
    ]);
    setLogs(logs || []);
    setEquipment(eq || []);
  }
  useEffect(() => { load(); }, [monthFilter]);

  const totalLitres = logs.reduce((s, l) => s + Number(l.litres || 0), 0);
  const totalAmount = logs.reduce((s, l) => s + Number(l.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Logs</div><div className="text-xl font-bold">{logs.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Litres</div><div className="text-xl font-bold">{totalLitres.toFixed(1)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Total cost</div><div className="text-xl font-bold">{fmtINR(totalAmount)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Avg ₹/L</div><div className="text-xl font-bold">{totalLitres > 0 ? (totalAmount / totalLitres).toFixed(1) : "—"}</div></CardContent></Card>
      </div>

      <div className="flex gap-2">
        <Input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="md:w-48" />
        <div className="flex-1" />
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Log fuel</Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Fuel logs</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead>Equipment</TableHead><TableHead>Project</TableHead>
                <TableHead className="text-right">Litres</TableHead><TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Amount</TableHead><TableHead>Hour mtr</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((l: any) => (
                <TableRow key={l.id}>
                  <TableCell>{l.log_date}</TableCell>
                  <TableCell><div className="font-medium">{l.equipment?.name}</div><div className="text-xs text-muted-foreground">{l.equipment?.code}</div></TableCell>
                  <TableCell className="text-xs">{l.projects?.name || "—"}</TableCell>
                  <TableCell className="text-right">{Number(l.litres).toFixed(1)}</TableCell>
                  <TableCell className="text-right">{l.rate ? `₹${l.rate}` : "—"}</TableCell>
                  <TableCell className="text-right">{l.amount ? fmtINR(Number(l.amount)) : "—"}</TableCell>
                  <TableCell className="text-xs">{l.hour_meter || "—"}</TableCell>
                </TableRow>
              ))}
              {logs.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No logs.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <FuelDrawer open={open} onClose={() => setOpen(false)} equipment={equipment} onSaved={load} />
    </div>
  );
}

function FuelDrawer({ open, onClose, equipment, onSaved }: any) {
  const [form, setForm] = useState({
    equipment_id: "", log_date: new Date().toISOString().slice(0, 10),
    litres: "", rate: "", hour_meter: "", odometer: "", project_id: "", notes: "",
  });
  const [projects, setProjects] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) supabase.from("projects").select("id,name").then(({ data }) => setProjects(data || []));
  }, [open]);

  async function save() {
    if (!form.equipment_id || !form.litres) { toast.error("Equipment & litres required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("equipment_fuel_logs").insert({
      equipment_id: form.equipment_id, log_date: form.log_date,
      litres: Number(form.litres), rate: form.rate ? Number(form.rate) : null,
      hour_meter: form.hour_meter ? Number(form.hour_meter) : null,
      odometer: form.odometer ? Number(form.odometer) : null,
      project_id: form.project_id || null, notes: form.notes || null,
      filled_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Fuel logged");
    setForm({ equipment_id: "", log_date: new Date().toISOString().slice(0, 10), litres: "", rate: "", hour_meter: "", odometer: "", project_id: "", notes: "" });
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Log fuel</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Equipment *</Label>
            <Select value={form.equipment_id} onValueChange={(v) => setForm({ ...form, equipment_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select equipment" /></SelectTrigger>
              <SelectContent>{equipment.map((e: any) => <SelectItem key={e.id} value={e.id}>{e.code} — {e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Date</Label><Input type="date" value={form.log_date} onChange={(e) => setForm({ ...form, log_date: e.target.value })} /></div>
            <div><Label>Project</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Litres *</Label><Input type="number" step="0.1" value={form.litres} onChange={(e) => setForm({ ...form, litres: e.target.value })} /></div>
            <div><Label>Rate ₹/L</Label><Input type="number" step="0.01" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Hour meter</Label><Input type="number" step="0.1" value={form.hour_meter} onChange={(e) => setForm({ ...form, hour_meter: e.target.value })} /></div>
            <div><Label>Odometer</Label><Input type="number" step="0.1" value={form.odometer} onChange={(e) => setForm({ ...form, odometer: e.target.value })} /></div>
          </div>
          <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
