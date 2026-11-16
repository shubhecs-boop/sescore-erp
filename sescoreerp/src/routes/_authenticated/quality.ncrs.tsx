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
import { PhotoGallery } from "@/components/photo-gallery";
import { Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/quality/ncrs")({ component: NCRsPage });

const SEV: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-700",
  medium: "bg-amber-500/15 text-amber-700",
  high: "bg-orange-500/15 text-orange-700",
  critical: "bg-red-500/15 text-red-700",
};
const STATUS: Record<string, string> = {
  open: "bg-red-500/15 text-red-700",
  accepted: "bg-blue-500/15 text-blue-700",
  rework: "bg-amber-500/15 text-amber-700",
  closed: "bg-emerald-500/15 text-emerald-700",
  rejected: "bg-slate-500/15 text-slate-700",
};

function NCRsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);

  async function load() {
    const [{ data }, { data: p }, { data: u }] = await Promise.all([
      supabase.from("qa_ncrs").select("*,projects(name)").order("raised_at", { ascending: false }).limit(200),
      supabase.from("projects").select("id,name").order("name"),
      supabase.from("profiles").select("id,full_name").order("full_name"),
    ]);
    setItems(data || []); setProjects(p || []); setUsers(u || []);
  }
  useEffect(() => { load(); }, []);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Raise NCR</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">NCRs ({items.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 && <div className="text-sm text-muted-foreground">No NCRs raised.</div>}
          {items.map((n) => {
            const overdue = n.target_close_date && n.status !== "closed" && n.target_close_date < today;
            return (
              <button key={n.id} onClick={() => setSelected(n)} className="w-full text-left p-3 border rounded-md hover:bg-muted/40">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={SEV[n.severity]}>{n.severity}</Badge>
                  <Badge className={STATUS[n.status]}>{n.status}</Badge>
                  {n.ncr_no && <span className="text-xs font-mono">#{n.ncr_no}</span>}
                  {n.projects?.name && <span className="text-xs text-muted-foreground">· {n.projects.name}</span>}
                  {(n.photos?.length ?? 0) > 0 && <span className="text-xs text-muted-foreground">📷 {n.photos.length}</span>}
                  {overdue && <Badge className="bg-red-500/15 text-red-700">overdue</Badge>}
                  {n.target_close_date && <span className="text-xs text-muted-foreground ml-auto">target {format(new Date(n.target_close_date), "dd MMM")}</span>}
                </div>
                <div className="text-sm mt-1 line-clamp-2">{n.description}</div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <NewDrawer open={open} onClose={() => setOpen(false)} projects={projects} users={users} onSaved={load} />
      <DetailDrawer item={selected} users={users} onClose={() => setSelected(null)} onSaved={load} setSelected={setSelected} />
    </div>
  );
}

function NewDrawer({ open, onClose, projects, users, onSaved }: any) {
  const [form, setForm] = useState({ project_id: "", severity: "medium", description: "", target_close_date: "", assigned_to: "" });
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!form.description) { toast.error("Description required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("qa_ncrs").insert({
      project_id: form.project_id || null,
      severity: form.severity as any, description: form.description,
      target_close_date: form.target_close_date || null,
      assigned_to: form.assigned_to || null,
      raised_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("NCR raised");
    setForm({ project_id: "", severity: "medium", description: "", target_close_date: "", assigned_to: "" });
    onSaved(); onClose();
  }
  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Raise NCR</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Severity</Label>
              <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["low","medium","high","critical"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Target close date</Label><Input type="date" value={form.target_close_date} onChange={(e) => setForm({ ...form, target_close_date: e.target.value })} /></div>
          </div>
          <div><Label>Project</Label>
            <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Assign to</Label>
            <Select value={form.assigned_to} onValueChange={(v) => setForm({ ...form, assigned_to: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{users.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.full_name || u.id}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Description *</Label><Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="text-xs text-muted-foreground">NCR # will be auto-generated. Photos can be added after saving.</div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Submit"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function DetailDrawer({ item, users, onClose, onSaved, setSelected }: any) {
  const [form, setForm] = useState({ root_cause: "", corrective_action: "", status: "open", assigned_to: "" });
  const [audit, setAudit] = useState<any[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  useEffect(() => {
    if (!item) return;
    setForm({ root_cause: item.root_cause || "", corrective_action: item.corrective_action || "", status: item.status, assigned_to: item.assigned_to || "" });
    setPhotos(item.photos || []);
    supabase.from("qa_ncr_audit").select("*").eq("ncr_id", item.id).order("created_at", { ascending: false })
      .then(({ data }) => setAudit(data || []));
  }, [item?.id]);
  if (!item) return null;
  const userName = (id: string) => users.find((u: any) => u.id === id)?.full_name || "—";

  async function save() {
    const { error } = await supabase.from("qa_ncrs").update({
      root_cause: form.root_cause || null, corrective_action: form.corrective_action || null,
      status: form.status as any, assigned_to: form.assigned_to || null,
    }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Updated"); onSaved(); onClose();
  }

  async function verifyAndClose() {
    if (!form.corrective_action) { toast.error("Capture corrective action before verifying"); return; }
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("qa_ncrs").update({
      status: "closed",
      corrective_action: form.corrective_action,
      root_cause: form.root_cause || null,
      verified_by: user?.id,
      verified_at: new Date().toISOString(),
      closed_at: new Date().toISOString(),
    }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Verified & closed"); onSaved(); onClose();
  }

  async function updatePhotos(next: string[]) {
    const { error } = await supabase.from("qa_ncrs").update({ photos: next }).eq("id", item.id);
    if (error) { toast.error(error.message); return; }
    setPhotos(next);
    setSelected({ ...item, photos: next });
  }

  return (
    <Drawer open={!!item} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={SEV[item.severity]}>{item.severity}</Badge>
            <Badge className={STATUS[item.status]}>{item.status}</Badge>
            {item.ncr_no && <span className="font-mono text-xs">#{item.ncr_no}</span>}
          </div>
        </DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="text-sm">{item.description}</div>

          <div className="grid grid-cols-2 gap-2">
            <div><Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["open","accepted","rework","closed","rejected"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Assigned to</Label>
              <Select value={form.assigned_to} onValueChange={(v) => setForm({ ...form, assigned_to: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{users.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.full_name || u.id}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <div><Label>Root cause</Label><Textarea rows={2} value={form.root_cause} onChange={(e) => setForm({ ...form, root_cause: e.target.value })} /></div>
          <div><Label>Corrective action</Label><Textarea rows={3} value={form.corrective_action} onChange={(e) => setForm({ ...form, corrective_action: e.target.value })} /></div>

          <div>
            <Label>Evidence photos</Label>
            <PhotoGallery paths={photos} folder={`ncrs/${item.id}`} onChange={updatePhotos} />
          </div>

          {item.verified_at && (
            <div className="text-xs bg-emerald-500/10 text-emerald-700 rounded p-2">
              <ShieldCheck className="w-3 h-3 inline mr-1" />
              Verified & closed by {userName(item.verified_by)} · {format(new Date(item.verified_at), "dd MMM yyyy HH:mm")}
            </div>
          )}

          <div>
            <div className="text-xs font-medium mb-1">Audit trail</div>
            <div className="space-y-1 max-h-48 overflow-y-auto border rounded p-2">
              {audit.length === 0 && <div className="text-xs text-muted-foreground">No history yet.</div>}
              {audit.map((a) => (
                <div key={a.id} className="text-xs border-b last:border-0 py-1">
                  <span className="font-medium capitalize">{a.action.replace(/_/g, " ")}</span>
                  {a.from_status && <> · <span className="text-muted-foreground">{a.from_status} → {a.to_status}</span></>}
                  <span className="text-muted-foreground"> · by {a.actor_name || "system"}{a.actor_role ? ` (${a.actor_role})` : ""}</span>
                  <span className="text-muted-foreground ml-1">· {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</span>
                </div>
              ))}
            </div>
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          {item.status !== "closed" && (
            <Button variant="default" onClick={verifyAndClose} className="bg-emerald-600 hover:bg-emerald-700">
              <ShieldCheck className="w-4 h-4 mr-1" /> Verify & close
            </Button>
          )}
          <Button onClick={save}>Save</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
