import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerTitle } from "@/components/detail-drawer";
import { format } from "date-fns";
import { Loader2, MessageSquareWarning, MapPin, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/field/rfis")({ component: RfiListPage });

type Rfi = {
  id: string; rfi_no: string | null; subject: string; body: string | null;
  status: string | null; priority: string | null; project_id: string;
  attachments: string[] | null; location_lat: number | null; location_lng: number | null;
  response: string | null; responded_at: string | null; created_at: string;
};
type ProjectLite = { id: string; name: string; project_code: string | null };

function priorityColor(p: string | null) {
  if (p === "high") return "destructive";
  if (p === "low") return "secondary";
  return "outline";
}
function statusColor(s: string | null) {
  if (s === "closed" || s === "answered") return "default";
  if (s === "in_progress") return "secondary";
  return "outline";
}

function RfiListPage() {
  const [rfis, setRfis] = useState<Rfi[]>([]);
  const [projects, setProjects] = useState<Record<string, ProjectLite>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "open" | "closed">("open");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Rfi | null>(null);
  const [response, setResponse] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("rfis")
      .select("id, rfi_no, subject, body, status, priority, project_id, attachments, location_lat, location_lng, response, responded_at, created_at")
      .order("created_at", { ascending: false }).limit(200);
    setRfis((data ?? []) as Rfi[]);
    const ids = Array.from(new Set((data ?? []).map((r) => r.project_id)));
    if (ids.length) {
      const { data: ps } = await supabase.from("projects").select("id, name, project_code").in("id", ids);
      const map: Record<string, ProjectLite> = {};
      (ps ?? []).forEach((p) => { map[p.id] = p as ProjectLite; });
      setProjects(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = rfis.filter((r) => {
    if (filter === "open" && (r.status === "closed" || r.status === "answered")) return false;
    if (filter === "closed" && r.status !== "closed" && r.status !== "answered") return false;
    if (search && !`${r.rfi_no} ${r.subject}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  async function saveResponse() {
    if (!selected) return;
    setSaving(true);
    const { error } = await supabase.from("rfis").update({
      response: response.trim() || null,
      responded_at: new Date().toISOString(),
      status: "answered",
    }).eq("id", selected.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Response saved");
    setSelected(null); setResponse("");
    load();
  }

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-24">
      <div className="flex items-center gap-2">
        <MessageSquareWarning className="w-5 h-5 text-primary" />
        <h1 className="text-xl font-semibold">RFIs</h1>
        <Badge variant="outline">{rfis.length}</Badge>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <Input placeholder="Search RFI no or subject…" value={search} onChange={(e) => setSearch(e.target.value)} className="sm:max-w-xs" />
        <div className="flex gap-1">
          {(["open", "closed", "all"] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize">{f}</Button>
          ))}
        </div>
      </div>

      {loading ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
        <div className="grid gap-2">
          {filtered.length === 0 && <p className="text-sm text-muted-foreground py-8 text-center">No RFIs found.</p>}
          {filtered.map((r) => {
            const proj = projects[r.project_id];
            return (
              <Card key={r.id} className="cursor-pointer hover:bg-accent/40" onClick={() => { setSelected(r); setResponse(r.response ?? ""); }}>
                <CardContent className="p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-muted-foreground">{r.rfi_no ?? "—"}</span>
                      <Badge variant={priorityColor(r.priority) as never}>{r.priority ?? "medium"}</Badge>
                      <Badge variant={statusColor(r.status) as never}>{r.status ?? "open"}</Badge>
                    </div>
                    <div className="font-medium text-sm mt-1 line-clamp-1">{r.subject}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{proj ? (proj.project_code ? `${proj.project_code} — ` : "") + proj.name : "—"}</span>
                      <span>· {format(new Date(r.created_at), "MMM d, HH:mm")}</span>
                      {(r.attachments?.length ?? 0) > 0 && <span className="inline-flex items-center gap-0.5"><ImageIcon className="w-3 h-3" />{r.attachments?.length}</span>}
                      {r.location_lat != null && <span className="inline-flex items-center gap-0.5"><MapPin className="w-3 h-3" />geo</span>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Drawer open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DrawerContent className="w-full sm:max-w-md">
          <DrawerHeader><DrawerTitle>{selected?.rfi_no ?? "RFI"}</DrawerTitle></DrawerHeader>
          <DrawerBody>
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant={priorityColor(selected.priority) as never}>{selected.priority ?? "medium"}</Badge>
              <Badge variant={statusColor(selected.status) as never}>{selected.status ?? "open"}</Badge>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Subject</div>
              <div className="font-medium">{selected.subject}</div>
            </div>
            {selected.body && (
              <div>
                <div className="text-xs text-muted-foreground">Details</div>
                <p className="text-sm whitespace-pre-wrap">{selected.body}</p>
              </div>
            )}
            {selected.location_lat != null && (
              <a className="text-xs text-primary inline-flex items-center gap-1"
                 href={`https://maps.google.com/?q=${selected.location_lat},${selected.location_lng}`}
                 target="_blank" rel="noreferrer">
                <MapPin className="w-3 h-3" /> {selected.location_lat.toFixed(5)}, {selected.location_lng?.toFixed(5)}
              </a>
            )}
            {(selected.attachments?.length ?? 0) > 0 && (
              <div>
                <div className="text-xs text-muted-foreground mb-1">Attachments</div>
                <div className="grid grid-cols-3 gap-2">
                  {selected.attachments!.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer" className="block aspect-square bg-muted rounded overflow-hidden">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}
            <div>
              <div className="text-xs text-muted-foreground mb-1">Response</div>
              <Textarea rows={4} value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Type the response / clarification" />
              {selected.responded_at && (
                <p className="text-[10px] text-muted-foreground mt-1">Last responded: {format(new Date(selected.responded_at), "PPp")}</p>
              )}
            </div>
            <Button onClick={saveResponse} disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save response & mark answered
            </Button>
          </div>
        )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
