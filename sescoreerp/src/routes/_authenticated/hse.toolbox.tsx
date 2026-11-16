import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/hse/toolbox")({ component: ToolboxPage });

function ToolboxPage() {
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const [{ data }, { data: p }] = await Promise.all([
      supabase.from("hse_toolbox_talks").select("*,projects(name)").order("talk_date", { ascending: false }).limit(100),
      supabase.from("projects").select("id,name").order("name"),
    ]);
    setItems(data || []); setProjects(p || []);
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Log toolbox talk</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Recent talks ({items.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 && <div className="text-sm text-muted-foreground">No talks logged yet.</div>}
          {items.map((t) => (
            <div key={t.id} className="p-3 border rounded-md">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-sm font-medium">{t.topic}</div>
                <span className="text-xs text-muted-foreground">{format(new Date(t.talk_date), "dd MMM yyyy")}</span>
                {t.projects?.name && <span className="text-xs text-muted-foreground">· {t.projects.name}</span>}
                <span className="text-xs text-muted-foreground ml-auto flex items-center gap-1"><Users className="w-3 h-3" /> {Array.isArray(t.attendees) ? t.attendees.length : 0}</span>
              </div>
              {t.notes && <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.notes}</div>}
            </div>
          ))}
        </CardContent>
      </Card>
      <NewDrawer open={open} onClose={() => setOpen(false)} projects={projects} onSaved={load} />
    </div>
  );
}

function NewDrawer({ open, onClose, projects, onSaved }: any) {
  const [form, setForm] = useState({ project_id: "", talk_date: format(new Date(), "yyyy-MM-dd"), topic: "", notes: "", attendees: "" });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.topic) { toast.error("Topic required"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const attendees = form.attendees.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
    const { error } = await supabase.from("hse_toolbox_talks").insert({
      project_id: form.project_id || null, talk_date: form.talk_date,
      topic: form.topic, notes: form.notes || null, conducted_by: user?.id, attendees,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Talk logged");
    setForm({ project_id: "", talk_date: format(new Date(), "yyyy-MM-dd"), topic: "", notes: "", attendees: "" });
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Log toolbox talk</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Date</Label><Input type="date" value={form.talk_date} onChange={(e) => setForm({ ...form, talk_date: e.target.value })} /></div>
            <div><Label>Project</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Topic *</Label><Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Working at heights" /></div>
          <div><Label>Notes</Label><Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div><Label>Attendees (comma or newline separated)</Label><Textarea rows={3} value={form.attendees} onChange={(e) => setForm({ ...form, attendees: e.target.value })} placeholder="Ravi, Suresh, Anil" /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
