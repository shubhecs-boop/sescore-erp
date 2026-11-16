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
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/quality/inspections")({ component: InspectionsPage });

const STATUS: Record<string, string> = {
  pass: "bg-emerald-500/15 text-emerald-700",
  fail: "bg-red-500/15 text-red-700",
  conditional: "bg-amber-500/15 text-amber-700",
  pending: "bg-slate-500/15 text-slate-700",
};

function InspectionsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const [{ data }, { data: p }, { data: tpl }] = await Promise.all([
      supabase.from("qa_inspections").select("*,projects(name),qa_checklist_templates(name)").order("performed_at", { ascending: false }).limit(200),
      supabase.from("projects").select("id,name").order("name"),
      supabase.from("qa_checklist_templates").select("id,name,items").eq("active", true).order("name"),
    ]);
    setItems(data || []); setProjects(p || []); setTemplates(tpl || []);
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> New inspection</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Inspections ({items.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 && <div className="text-sm text-muted-foreground">No inspections recorded.</div>}
          {items.map((i) => (
            <div key={i.id} className="p-3 border rounded-md">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className={STATUS[i.status]}>{i.status}</Badge>
                <span className="text-sm font-medium">{i.qa_checklist_templates?.name || "—"}</span>
                {i.score != null && <span className="text-xs text-muted-foreground">Score {i.score}%</span>}
                {i.projects?.name && <span className="text-xs text-muted-foreground">· {i.projects.name}</span>}
                <span className="text-xs text-muted-foreground ml-auto">{formatDistanceToNow(new Date(i.performed_at), { addSuffix: true })}</span>
              </div>
              {i.location && <div className="text-xs text-muted-foreground mt-1">📍 {i.location}</div>}
              {i.notes && <div className="text-xs mt-1">{i.notes}</div>}
            </div>
          ))}
        </CardContent>
      </Card>
      <NewDrawer open={open} onClose={() => setOpen(false)} projects={projects} templates={templates} onSaved={load} />
    </div>
  );
}

function NewDrawer({ open, onClose, projects, templates, onSaved }: any) {
  const [tplId, setTplId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [results, setResults] = useState<{ label: string; status: string; note: string; required?: boolean }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!tplId) { setResults([]); return; }
    const tpl = templates.find((t: any) => t.id === tplId);
    if (tpl) setResults(tpl.items.map((it: any) => ({ label: it.label, required: !!it.required, status: "pass", note: "" })));
  }, [tplId]);

  function setRes(idx: number, patch: any) {
    setResults(results.map((r, i) => i === idx ? { ...r, ...patch } : r));
  }

  async function save() {
    if (!tplId || results.length === 0) { toast.error("Pick a template"); return; }
    const passes = results.filter((r) => r.status === "pass").length;
    const fails = results.filter((r) => r.status === "fail").length;
    const score = Math.round((passes / results.length) * 100);
    const status = fails > 0 ? "fail" : (results.some((r) => r.status === "conditional") ? "conditional" : "pass");
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("qa_inspections").insert({
      project_id: projectId || null, template_id: tplId,
      location: location || null, notes: notes || null,
      results, score, status: status as any, performed_by: user?.id,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Inspection saved");
    setTplId(""); setProjectId(""); setLocation(""); setNotes(""); setResults([]);
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o: boolean) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">New inspection</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div><Label>Template *</Label>
            <Select value={tplId} onValueChange={setTplId}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{templates.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} /></div>
          </div>

          {results.length > 0 && (
            <div className="border rounded p-2 space-y-2">
              <div className="text-xs font-medium">Checklist</div>
              {results.map((r, idx) => (
                <div key={idx} className="space-y-1 border-b pb-2 last:border-0">
                  <div className="text-xs">{r.label}{r.required ? " *" : ""}</div>
                  <div className="flex gap-2">
                    {(["pass","conditional","fail"] as const).map((s) => (
                      <button key={s} onClick={() => setRes(idx, { status: s })}
                        className={cn("px-2 py-0.5 text-xs rounded border",
                          r.status === s ? STATUS[s] : "text-muted-foreground")}
                      >{s}</button>
                    ))}
                  </div>
                  {r.status !== "pass" && (
                    <Input className="h-8 text-xs" placeholder="Note" value={r.note} onChange={(e) => setRes(idx, { note: e.target.value })} />
                  )}
                </div>
              ))}
            </div>
          )}

          <div><Label>Overall notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
