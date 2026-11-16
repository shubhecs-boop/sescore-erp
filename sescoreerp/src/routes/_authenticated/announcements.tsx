import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Megaphone, Loader2, AlertTriangle, Info, CheckCircle2, AlertOctagon } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/announcements")({
  component: Announcements,
});

const ROLES = ["super_admin","admin","director","tender_manager","project_manager","purchase_manager","accounts","hr","store_keeper","site_engineer","employee"];

type A = {
  id: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning" | "critical";
  audience_roles: string[];
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  send_email: boolean;
  created_at: string;
};

const SEV_ICON = { info: Info, success: CheckCircle2, warning: AlertTriangle, critical: AlertOctagon };
const SEV_STYLE = {
  info: "border-sky-500/40 bg-sky-500/5",
  success: "border-emerald-500/40 bg-emerald-500/5",
  warning: "border-amber-500/40 bg-amber-500/5",
  critical: "border-rose-500/40 bg-rose-500/5",
};

/** ISO/UTC instant -> value for <input type="datetime-local"> in local wall-clock time. */
function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function Announcements() {
  const { roles } = useAuth();
  const canManage = roles.some(r => ["super_admin","admin","director","hr"].includes(r));
  const [rows, setRows] = useState<A[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<A> | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from("announcements").select("*").order("created_at", { ascending: false });
    setRows((data ?? []) as A[]);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  function openEditor(a?: A) {
    if (a) {
      setEditing({ ...a, starts_at: toLocalInput(a.starts_at), ends_at: a.ends_at ? toLocalInput(a.ends_at) : null });
      setOpen(true);
      return;
    }
    setEditing({
      title: "",
      body: "",
      severity: "info",
      audience_roles: [],
      starts_at: toLocalInput(new Date().toISOString()),
      ends_at: null,
      is_active: true,
      send_email: false,
    });
    setOpen(true);
  }

  async function save() {
    if (!editing) return;
    if (!editing.title?.trim() || !editing.body?.trim()) return toast.error("Title and body required");
    setSaving(true);
    try {
      const payload = {
        title: editing.title.trim(),
        body: editing.body.trim(),
        severity: editing.severity ?? "info",
        audience_roles: editing.audience_roles ?? [],
        starts_at: editing.starts_at ? new Date(editing.starts_at).toISOString() : new Date().toISOString(),
        ends_at: editing.ends_at ? new Date(editing.ends_at).toISOString() : null,
        is_active: editing.is_active ?? true,
        send_email: editing.send_email ?? false,
      };
      if (editing.id) {
        const { error } = await supabase.from("announcements").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const uid = (await supabase.auth.getUser()).data.user?.id ?? "";
        const { data: prof } = uid ? await supabase.from("profiles").select("company_id").eq("id", uid).maybeSingle() : { data: null };
        const { error } = await supabase.from("announcements").insert({ ...payload, company_id: prof?.company_id ?? null, created_by: uid || null });
        if (error) throw error;
      }
      toast.success("Saved");
      setOpen(false);
      load();
    } catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  }

  async function remove(a: A) {
    if (!confirm(`Delete announcement "${a.title}"?`)) return;
    const { error } = await supabase.from("announcements").delete().eq("id", a.id);
    if (error) return toast.error(error.message);
    load();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:flex-wrap sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold flex items-center gap-2"><Megaphone className="h-6 w-6" />Announcements</h1>
          <p className="text-sm text-muted-foreground">Company-wide notices shown as a banner at the top of every page.</p>
        </div>
        {canManage && <Button onClick={() => openEditor()}><Plus className="h-4 w-4 mr-1" />New</Button>}
      </div>

      {loading ? (
        <div className="space-y-2">{[0,1,2].map(i => <Card key={i} className="p-4"><div className="h-4 w-1/3 bg-muted rounded animate-pulse" /></Card>)}</div>
      ) : rows.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">No announcements yet.</Card>
      ) : (
        <div className="space-y-2">
          {rows.map((a) => {
            const Ico = SEV_ICON[a.severity] ?? Info;
            const active = a.is_active && new Date(a.starts_at) <= new Date() && (!a.ends_at || new Date(a.ends_at) >= new Date());
            return (
              <Card key={a.id} className={`p-4 border-l-4 ${SEV_STYLE[a.severity]}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Ico className="h-4 w-4" />
                      <div className="font-medium truncate">{a.title}</div>
                      <Badge variant={active ? "default" : "secondary"}>{active ? "Live" : "Inactive"}</Badge>
                      <Badge variant="outline">{a.severity}</Badge>
                    </div>
                    <p className="text-sm mt-1 whitespace-pre-wrap">{a.body}</p>
                    <div className="text-xs text-muted-foreground mt-2 flex flex-wrap gap-3">
                      <span>From {format(new Date(a.starts_at), "dd MMM yyyy HH:mm")}</span>
                      {a.ends_at && <span>Until {format(new Date(a.ends_at), "dd MMM yyyy HH:mm")}</span>}
                      {a.audience_roles.length > 0 && <span>To: {a.audience_roles.join(", ")}</span>}
                      {a.audience_roles.length === 0 && <span>To: everyone</span>}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex gap-1 shrink-0">
                      <Button size="sm" variant="ghost" onClick={() => openEditor(a)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(a)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {canManage && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing?.id ? "Edit announcement" : "New announcement"}</DialogTitle></DialogHeader>
            {editing && (
              <div className="space-y-3">
                <label className="block"><div className="text-xs font-medium mb-1">Title *</div>
                  <Input value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                </label>
                <label className="block"><div className="text-xs font-medium mb-1">Body *</div>
                  <Textarea rows={4} value={editing.body ?? ""} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block"><div className="text-xs font-medium mb-1">Severity</div>
                    <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={editing.severity ?? "info"} onChange={(e) => setEditing({ ...editing, severity: e.target.value as A["severity"] })}>
                      <option value="info">Info</option><option value="success">Success</option><option value="warning">Warning</option><option value="critical">Critical</option>
                    </select>
                  </label>
                  <div className="flex gap-4 items-end pb-1">
                    <label className="flex items-center gap-2"><Checkbox checked={editing.is_active ?? true} onCheckedChange={(v) => setEditing({ ...editing, is_active: !!v })} /><span className="text-sm">Active</span></label>
                    <label className="flex items-center gap-2"><Checkbox checked={editing.send_email ?? false} onCheckedChange={(v) => setEditing({ ...editing, send_email: !!v })} /><span className="text-sm">Send email</span></label>
                  </div>
                  <label className="block"><div className="text-xs font-medium mb-1">Starts</div>
                    <Input type="datetime-local" value={editing.starts_at ?? ""} onChange={(e) => setEditing({ ...editing, starts_at: e.target.value })} />
                  </label>
                  <label className="block"><div className="text-xs font-medium mb-1">Ends (optional)</div>
                    <Input type="datetime-local" value={editing.ends_at ?? ""} onChange={(e) => setEditing({ ...editing, ends_at: e.target.value || null })} />
                  </label>
                </div>
                <div>
                  <div className="text-xs font-medium mb-2">Audience roles (leave empty = everyone)</div>
                  <div className="flex flex-wrap gap-2">
                    {ROLES.map(r => (
                      <label key={r} className="flex items-center gap-1 text-sm border rounded px-2 py-1">
                        <Checkbox checked={editing.audience_roles?.includes(r) ?? false} onCheckedChange={(v) => {
                          const cur = new Set(editing.audience_roles ?? []);
                          if (v) cur.add(r); else cur.delete(r);
                          setEditing({ ...editing, audience_roles: Array.from(cur) });
                        }} />
                        <span>{r}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
