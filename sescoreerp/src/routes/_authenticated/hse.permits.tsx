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
import { format, formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/_authenticated/hse/permits")({ component: PermitsPage });

const STATUS: Record<string, string> = {
  draft: "bg-slate-500/15 text-slate-700",
  active: "bg-emerald-500/15 text-emerald-700",
  expired: "bg-red-500/15 text-red-700",
  closed: "bg-blue-500/15 text-blue-700",
  cancelled: "bg-muted text-muted-foreground",
};

function PermitsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const [{ data }, { data: p }] = await Promise.all([
      supabase.from("hse_permits").select("*,projects(name)").order("valid_from", { ascending: false }).limit(200),
      supabase.from("projects").select("id,name").order("name"),
    ]);
    // mark expired (client-side flag for display)
    const now = Date.now();
    const cleaned = (data || []).map((p: any) => ({
      ...p,
      _expired: p.status === "active" && new Date(p.valid_to).getTime() < now,
    }));
    setItems(cleaned); setProjects(p || []);
  }
  useEffect(() => { load(); }, []);

  async function close(id: string) {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("hse_permits").update({
      status: "closed", closed_at: new Date().toISOString(), closed_by: user?.id,
    }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Permit closed"); load(); }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Issue permit</Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Permits ({items.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 && <div className="text-sm text-muted-foreground">No permits issued.</div>}
          {items.map((p) => {
            const tone = p._expired ? STATUS.expired : STATUS[p.status];
            const label = p._expired ? "expired" : p.status;
            return (
              <div key={p.id} className="p-3 border rounded-md">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={tone}>{label}</Badge>
                  <span className="text-sm font-medium uppercase">{p.permit_type.replace("_", " ")}</span>
                  {p.permit_no && <span className="text-xs text-muted-foreground">#{p.permit_no}</span>}
                  {p.projects?.name && <span className="text-xs text-muted-foreground">· {p.projects.name}</span>}
                  {p.status === "active" && !p._expired && (
                    <Button size="sm" variant="outline" className="ml-auto" onClick={() => close(p.id)}>Close</Button>
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Valid {format(new Date(p.valid_from), "dd MMM HH:mm")} → {format(new Date(p.valid_to), "dd MMM HH:mm")}
                  {p.status === "active" && <> · expires {formatDistanceToNow(new Date(p.valid_to), { addSuffix: true })}</>}
                </div>
                {p.location && <div className="text-xs mt-1">📍 {p.location}</div>}
                {p.issued_to && <div className="text-xs mt-1">Issued to: {p.issued_to}</div>}
                {p.hazards && <div className="text-xs mt-1"><span className="font-medium">Hazards:</span> {p.hazards}</div>}
                {p.controls && <div className="text-xs mt-1"><span className="font-medium">Controls:</span> {p.controls}</div>}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <NewDrawer open={open} onClose={() => setOpen(false)} projects={projects} onSaved={load} />
    </div>
  );
}

function NewDrawer({ open, onClose, projects, onSaved }: any) {
  const today = format(new Date(), "yyyy-MM-dd'T'HH:mm");
  const tomorrow = format(new Date(Date.now() + 8 * 3600000), "yyyy-MM-dd'T'HH:mm");
  const [form, setForm] = useState({
    project_id: "", permit_no: "", permit_type: "general", issued_to: "", location: "",
    hazards: "", controls: "", valid_from: today, valid_to: tomorrow, status: "active",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.valid_from || !form.valid_to) { toast.error("Validity required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("hse_permits").insert({
      project_id: form.project_id || null, permit_no: form.permit_no || null,
      permit_type: form.permit_type as any, issued_to: form.issued_to || null,
      location: form.location || null, hazards: form.hazards || null, controls: form.controls || null,
      valid_from: form.valid_from, valid_to: form.valid_to, status: form.status as any, issued_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Permit issued"); onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Issue permit-to-work</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Permit type</Label>
              <Select value={form.permit_type} onValueChange={(v) => setForm({ ...form, permit_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["hot_work","height","confined_space","electrical","excavation","lifting","general"].map(s => <SelectItem key={s} value={s}>{s.replace("_"," ")}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Permit #</Label><Input value={form.permit_no} onChange={(e) => setForm({ ...form, permit_no: e.target.value })} /></div>
          </div>
          <div><Label>Project</Label>
            <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
              <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
              <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Valid from *</Label><Input type="datetime-local" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} /></div>
            <div><Label>Valid to *</Label><Input type="datetime-local" value={form.valid_to} onChange={(e) => setForm({ ...form, valid_to: e.target.value })} /></div>
          </div>
          <div><Label>Issued to</Label><Input value={form.issued_to} onChange={(e) => setForm({ ...form, issued_to: e.target.value })} placeholder="Crew / contractor" /></div>
          <div><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          <div><Label>Hazards</Label><Textarea rows={2} value={form.hazards} onChange={(e) => setForm({ ...form, hazards: e.target.value })} /></div>
          <div><Label>Controls</Label><Textarea rows={2} value={form.controls} onChange={(e) => setForm({ ...form, controls: e.target.value })} /></div>
          <div><Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{["draft","active"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Issue"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
