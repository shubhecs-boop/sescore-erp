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
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/hse/incidents")({ component: IncidentsPage });

const SEV: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-700",
  medium: "bg-amber-500/15 text-amber-700",
  high: "bg-orange-500/15 text-orange-700",
  critical: "bg-red-500/15 text-red-700",
};
const STATUS: Record<string, string> = {
  open: "bg-red-500/15 text-red-700",
  investigating: "bg-amber-500/15 text-amber-700",
  closed: "bg-emerald-500/15 text-emerald-700",
};

function IncidentsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);
  const [filter, setFilter] = useState("all");

  async function load() {
    const [{ data }, { data: p }] = await Promise.all([
      supabase.from("hse_incidents").select("*,projects(name)").order("occurred_at", { ascending: false }).limit(200),
      supabase.from("projects").select("id,name").order("name"),
    ]);
    setItems(data || []); setProjects(p || []);
  }
  useEffect(() => { load(); }, []);

  const filtered = filter === "all" ? items : items.filter((i) => i.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="investigating">Investigating</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <div className="ml-auto"><Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Report incident</Button></div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Incidents ({filtered.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {filtered.length === 0 && <div className="text-sm text-muted-foreground">No incidents.</div>}
          {filtered.map((i) => (
            <button key={i.id} onClick={() => setSelected(i)} className="w-full text-left p-3 border rounded-md hover:bg-muted/40">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className={SEV[i.severity]}>{i.severity}</Badge>
                <Badge className={STATUS[i.status]}>{i.status}</Badge>
                <span className="text-xs uppercase tracking-wide text-muted-foreground">{i.incident_type.replace("_", " ")}</span>
                {i.projects?.name && <span className="text-xs text-muted-foreground">· {i.projects.name}</span>}
                <span className="text-xs text-muted-foreground ml-auto">{formatDistanceToNow(new Date(i.occurred_at), { addSuffix: true })}</span>
              </div>
              <div className="text-sm mt-1 line-clamp-2">{i.description}</div>
              {i.location && <div className="text-xs text-muted-foreground mt-1">📍 {i.location}</div>}
            </button>
          ))}
        </CardContent>
      </Card>

      <ReportDrawer open={open} onClose={() => setOpen(false)} projects={projects} onSaved={load} />
      <DetailDrawer item={selected} onClose={() => setSelected(null)} onSaved={load} />
    </div>
  );
}

function ReportDrawer({ open, onClose, projects, onSaved }: any) {
  const [form, setForm] = useState({ project_id: "", incident_type: "near_miss", severity: "low", location: "", description: "", immediate_action: "" });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.description) { toast.error("Description required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("hse_incidents").insert({
      project_id: form.project_id || null,
      incident_type: form.incident_type as any, severity: form.severity as any,
      location: form.location || null, description: form.description,
      immediate_action: form.immediate_action || null, reported_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Incident reported");
    setForm({ project_id: "", incident_type: "near_miss", severity: "low", location: "", description: "", immediate_action: "" });
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Report HSE incident</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Type</Label>
              <Select value={form.incident_type} onValueChange={(v) => setForm({ ...form, incident_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["injury","near_miss","property_damage","environmental","fire","other"].map(s => <SelectItem key={s} value={s}>{s.replace("_"," ")}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Severity</Label>
              <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["low","medium","high","critical"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Project</Label>
            <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Site/area" /></div>
          <div><Label>Description *</Label><Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div><Label>Immediate action taken</Label><Textarea rows={2} value={form.immediate_action} onChange={(e) => setForm({ ...form, immediate_action: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Submit"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function DetailDrawer({ item, onClose, onSaved }: any) {
  const [actions, setActions] = useState<any[]>([]);
  const [newAction, setNewAction] = useState("");
  const [rootCause, setRootCause] = useState("");
  const [status, setStatus] = useState("open");

  useEffect(() => {
    if (!item) return;
    setRootCause(item.root_cause || ""); setStatus(item.status);
    supabase.from("hse_incident_actions").select("*").eq("incident_id", item.id).order("created_at")
      .then(({ data }) => setActions(data || []));
  }, [item?.id]);

  if (!item) return null;

  async function addAction() {
    if (!newAction) return;
    const { error } = await supabase.from("hse_incident_actions").insert({ incident_id: item.id, action: newAction });
    if (error) { toast.error(error.message); return; }
    setNewAction("");
    const { data } = await supabase.from("hse_incident_actions").select("*").eq("incident_id", item.id).order("created_at");
    setActions(data || []);
  }

  async function saveStatus() {
    const { error } = await supabase.from("hse_incidents").update({
      status: status as any, root_cause: rootCause || null,
      closed_at: status === "closed" ? new Date().toISOString() : null,
    }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Updated"); onSaved(); onClose();
  }

  return (
    <Drawer open={!!item} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader>
          <div className="flex items-center gap-2">
            <Badge className={SEV[item.severity]}>{item.severity}</Badge>
            <span className="font-semibold uppercase text-xs">{item.incident_type.replace("_"," ")}</span>
          </div>
        </DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="text-sm">{item.description}</div>
          {item.location && <div className="text-xs text-muted-foreground">📍 {item.location}</div>}
          {item.immediate_action && <div className="text-xs"><span className="font-medium">Immediate action:</span> {item.immediate_action}</div>}

          <div><Label>Root cause</Label><Textarea rows={2} value={rootCause} onChange={(e) => setRootCause(e.target.value)} /></div>
          <div><Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{["open","investigating","closed"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="border-t pt-3">
            <div className="text-sm font-medium mb-2">Corrective actions</div>
            <div className="space-y-1">
              {actions.map((a) => (
                <div key={a.id} className="text-xs p-2 border rounded flex justify-between gap-2">
                  <span>{a.action}</span>
                  {a.completed_at ? <Badge className="bg-emerald-500/15 text-emerald-700">done</Badge> : <Badge className="bg-amber-500/15 text-amber-700">pending</Badge>}
                </div>
              ))}
              {actions.length === 0 && <div className="text-xs text-muted-foreground">No actions yet.</div>}
            </div>
            <div className="flex gap-2 mt-2">
              <Input value={newAction} onChange={(e) => setNewAction(e.target.value)} placeholder="Add action…" />
              <Button onClick={addAction} variant="outline">Add</Button>
            </div>
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button onClick={saveStatus}>Save</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
