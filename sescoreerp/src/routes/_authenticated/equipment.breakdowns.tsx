import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus, AlertTriangle, CheckCircle2 } from "lucide-react";
import { PhotoGallery } from "@/components/photo-gallery";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/equipment/breakdowns")({ component: BreakdownsPage });

const SEV_TONE: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-700",
  medium: "bg-amber-500/15 text-amber-700",
  high: "bg-orange-500/15 text-orange-700",
  critical: "bg-red-500/15 text-red-700",
};

function BreakdownsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [resolving, setResolving] = useState<any | null>(null);

  async function load() {
    const [{ data }, { data: eq }] = await Promise.all([
      supabase.from("equipment_breakdowns").select("*,equipment(code,name),projects(name)").order("reported_at", { ascending: false }).limit(200),
      supabase.from("equipment").select("id,code,name").order("code"),
    ]);
    setItems(data || []);
    setEquipment(eq || []);
  }
  useEffect(() => { load(); }, []);

  const active = items.filter((i) => !i.resolved_at);
  const resolved = items.filter((i) => i.resolved_at);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Card><CardContent className="p-4"><div className="text-xs text-red-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Active</div><div className="text-xl font-bold text-red-600">{active.length}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Resolved (recent)</div><div className="text-xl font-bold text-emerald-600">{resolved.length}</div></CardContent></Card>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Report breakdown</Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Active breakdowns</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {active.length === 0 && <div className="text-sm text-muted-foreground">No active breakdowns. All running.</div>}
          {active.map((b) => (
            <div key={b.id} className="flex items-start gap-3 p-3 border rounded-md flex-wrap">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="text-sm font-medium">{b.equipment?.name} <span className="text-xs text-muted-foreground">({b.equipment?.code})</span></div>
                  <Badge className={SEV_TONE[b.severity]}>{b.severity}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {b.projects?.name && `${b.projects.name} · `}reported {formatDistanceToNow(new Date(b.reported_at), { addSuffix: true })}
                </div>
                <div className="text-sm">{b.description}</div>
                <PhotoGallery
                  paths={b.photos ?? []}
                  folder={`breakdowns/${b.id}`}
                  onChange={async (next) => {
                    const { error } = await supabase.from("equipment_breakdowns").update({ photos: next }).eq("id", b.id);
                    if (error) { toast.error(error.message); return; }
                    load();
                  }}
                />
              </div>
              <Button size="sm" onClick={() => setResolving(b)}>Resolve</Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Resolved (last 50)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {resolved.slice(0, 50).map((b) => (
            <div key={b.id} className="flex items-start gap-3 p-3 border rounded-md opacity-80">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="text-sm font-medium">{b.equipment?.name} <span className="text-xs text-muted-foreground">({b.equipment?.code})</span></div>
                <div className="text-xs text-muted-foreground">Down {b.downtime_hours || "?"}h · Resolved {formatDistanceToNow(new Date(b.resolved_at), { addSuffix: true })}</div>
                {b.resolution && <div className="text-xs"><span className="font-medium">Fix:</span> {b.resolution}</div>}
                {(b.photos?.length ?? 0) > 0 && (
                  <PhotoGallery paths={b.photos} folder={`breakdowns/${b.id}`} onChange={() => {}} readOnly />
                )}
              </div>
              <Badge className={SEV_TONE[b.severity]}>{b.severity}</Badge>
            </div>
          ))}
          {resolved.length === 0 && <div className="text-sm text-muted-foreground">None.</div>}
        </CardContent>
      </Card>

      <ReportDrawer open={open} onClose={() => setOpen(false)} equipment={equipment} onSaved={load} />
      <ResolveDrawer record={resolving} onClose={() => setResolving(null)} onSaved={load} />
    </div>
  );
}

function ReportDrawer({ open, onClose, equipment, onSaved }: any) {
  const [form, setForm] = useState({ equipment_id: "", project_id: "", severity: "medium", description: "" });
  const [projects, setProjects] = useState<any[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) supabase.from("projects").select("id,name").then(({ data }) => setProjects(data || []));
  }, [open]);

  async function save() {
    if (!form.equipment_id || !form.description) { toast.error("Equipment & description required"); return; }
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: row, error } = await supabase.from("equipment_breakdowns").insert({
        equipment_id: form.equipment_id, project_id: form.project_id || null,
        severity: form.severity, description: form.description, reported_by: user?.id,
      }).select("id").single();
      if (error) throw error;

      // Upload any attached photos and patch the row
      if (files.length && row) {
        const paths: string[] = [];
        for (const f of files) {
          const safe = f.name.replace(/[^a-zA-Z0-9.\-]+/g, "_");
          const path = `breakdowns/${row.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
          const { error: ue } = await supabase.storage.from("documents").upload(path, f);
          if (!ue) paths.push(path);
        }
        if (paths.length) await supabase.from("equipment_breakdowns").update({ photos: paths }).eq("id", row.id);
      }

      toast.success("Breakdown reported");
      setForm({ equipment_id: "", project_id: "", severity: "medium", description: "" });
      setFiles([]);
      onSaved(); onClose();
    } catch (e: any) {
      toast.error(e?.message || "Failed");
    } finally { setSaving(false); }
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Report breakdown</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Equipment *</Label>
            <Select value={form.equipment_id} onValueChange={(v) => setForm({ ...form, equipment_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{equipment.map((e: any) => <SelectItem key={e.id} value={e.id}>{e.code} — {e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Project</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Severity</Label>
              <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["low","medium","high","critical"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Description *</Label><Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What happened?" /></div>
          <div>
            <Label>Photos (optional)</Label>
            <Input
              type="file" accept="image/*" multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            {files.length > 0 && <div className="text-xs text-muted-foreground mt-1">{files.length} selected</div>}
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Submit"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function ResolveDrawer({ record, onClose, onSaved }: any) {
  const [form, setForm] = useState({ root_cause: "", resolution: "", downtime_hours: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (record) {
      const hours = ((Date.now() - new Date(record.reported_at).getTime()) / 3600000).toFixed(1);
      setForm({ root_cause: "", resolution: "", downtime_hours: hours });
    }
  }, [record?.id]);

  async function save() {
    if (!record) return;
    setSaving(true);
    const { error } = await supabase.from("equipment_breakdowns").update({
      resolved_at: new Date().toISOString(),
      root_cause: form.root_cause || null,
      resolution: form.resolution || null,
      downtime_hours: form.downtime_hours ? Number(form.downtime_hours) : null,
    }).eq("id", record.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Resolved"); onSaved(); onClose();
  }

  return (
    <Drawer open={!!record} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Resolve breakdown</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          {record && <div className="text-sm border rounded p-3 bg-muted/30">
            <div className="font-medium">{record.equipment?.name}</div>
            <div className="text-xs text-muted-foreground">{record.description}</div>
          </div>}
          <div><Label>Root cause</Label><Textarea rows={2} value={form.root_cause} onChange={(e) => setForm({ ...form, root_cause: e.target.value })} /></div>
          <div><Label>Resolution / fix</Label><Textarea rows={3} value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} /></div>
          <div><Label>Downtime (hours)</Label><Input type="number" step="0.1" value={form.downtime_hours} onChange={(e) => setForm({ ...form, downtime_hours: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Mark resolved"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
