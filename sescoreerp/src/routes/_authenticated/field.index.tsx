import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  WifiOff, Wifi, CloudUpload, Camera, Trash2, Loader2, Plus, HardHat,
  ClipboardList, Ruler, FileCheck2, Check, X, RefreshCw, AlertTriangle, MessageSquareWarning,
} from "lucide-react";
import { toast } from "sonner";
import { enqueueOp, listOps, removeOp, type QueuedOp, type QueuedPhoto } from "@/lib/field-ops-queue";
import {
  syncAllFieldOps, type SnagPayload, type IndentPayload,
  type RaMeasurePayload, type RaApprovePayload, type RfiPayload,
} from "@/lib/field-ops-sync";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/field/")({ component: FieldOpsHub });

type ProjectLite = { id: string; name: string; project_code: string | null };

function useOnline() {
  const [on, setOn] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  useEffect(() => {
    const u = () => setOn(true), d = () => setOn(false);
    window.addEventListener("online", u); window.addEventListener("offline", d);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", d); };
  }, []);
  return on;
}

function geolocate(): Promise<{ lat: number | null; lng: number | null }> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve({ lat: null, lng: null });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve({ lat: null, lng: null }),
      { maximumAge: 60_000, timeout: 5_000 },
    );
  });
}

function FieldOpsHub() {
  const { user } = useAuth();
  const online = useOnline();
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [pending, setPending] = useState<QueuedOp[]>([]);
  const [syncing, setSyncing] = useState(false);

  const refreshPending = useCallback(async () => setPending(await listOps()), []);

  useEffect(() => {
    refreshPending();
    if (!online) return;
    supabase.from("projects").select("id, name, project_code")
      .eq("status", "active")
      .order("name").limit(200)
      .then(({ data }) => { if (data) setProjects(data as ProjectLite[]); });
  }, [online, refreshPending]);

  useEffect(() => {
    const h = () => refreshPending();
    window.addEventListener("field-ops-sync", h);
    return () => window.removeEventListener("field-ops-sync", h);
  }, [refreshPending]);

  async function runSync() {
    if (!online) { toast.error("You're offline"); return; }
    setSyncing(true);
    try {
      const r = await syncAllFieldOps();
      const ok = r.filter((x) => x.status === "synced").length;
      const err = r.filter((x) => x.status === "error").length;
      if (ok) toast.success(`Synced ${ok}`);
      if (err) toast.error(`${err} failed`);
      await refreshPending();
    } finally { setSyncing(false); }
  }

  return (
    <div className="space-y-3 max-w-2xl mx-auto pb-24">
      {/* Sticky status bar */}
      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-background/95 backdrop-blur border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold">Field Ops</h1>
          {online
            ? <Badge variant="outline" className="gap-1"><Wifi className="w-3 h-3 text-emerald-500" /> Online</Badge>
            : <Badge variant="outline" className="gap-1"><WifiOff className="w-3 h-3 text-amber-500" /> Offline</Badge>}
        </div>
        {pending.length > 0 && (
          <Button size="sm" variant="outline" onClick={runSync} disabled={!online || syncing}>
            {syncing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-1" />}
            {pending.length} queued
          </Button>
        )}
      </div>

      {/* DSR shortcut */}
      <Link to="/dsr/offline" className="block">
        <Card className="hover:bg-accent/50 transition">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <HardHat className="w-5 h-5 text-primary" />
              <div>
                <div className="font-medium text-sm">Daily Site Report</div>
                <div className="text-xs text-muted-foreground">Manpower, photos, weather — works offline</div>
              </div>
            </div>
            <Plus className="w-4 h-4 text-muted-foreground" />
          </CardContent>
        </Card>
      </Link>

      <Tabs defaultValue="punch" className="w-full">
        <TabsList className="grid grid-cols-5 w-full">
          <TabsTrigger value="punch" className="text-xs"><ClipboardList className="w-3 h-3 mr-1" />Snag</TabsTrigger>
          <TabsTrigger value="rfi" className="text-xs"><MessageSquareWarning className="w-3 h-3 mr-1" />RFI</TabsTrigger>
          <TabsTrigger value="indent" className="text-xs"><Plus className="w-3 h-3 mr-1" />Indent</TabsTrigger>
          <TabsTrigger value="measure" className="text-xs"><Ruler className="w-3 h-3 mr-1" />Measure</TabsTrigger>
          <TabsTrigger value="approve" className="text-xs"><FileCheck2 className="w-3 h-3 mr-1" />RA</TabsTrigger>
        </TabsList>

        <TabsContent value="punch" className="mt-3"><PunchPanel projects={projects} userId={user?.id ?? null} onQueued={refreshPending} online={online} /></TabsContent>
        <TabsContent value="rfi" className="mt-3"><RfiPanel projects={projects} userId={user?.id ?? null} onQueued={refreshPending} online={online} /></TabsContent>
        <TabsContent value="indent" className="mt-3"><IndentPanel projects={projects} userId={user?.id ?? null} onQueued={refreshPending} online={online} /></TabsContent>
        <TabsContent value="measure" className="mt-3"><MeasurePanel projects={projects} onQueued={refreshPending} online={online} /></TabsContent>
        <TabsContent value="approve" className="mt-3"><ApprovePanel onQueued={refreshPending} online={online} /></TabsContent>
      </Tabs>

      {/* Pending queue */}
      {pending.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold">Queued ({pending.length})</h2>
              <Button size="sm" variant="ghost" onClick={runSync} disabled={!online || syncing}>
                <RefreshCw className={`w-4 h-4 mr-1 ${syncing ? "animate-spin" : ""}`} /> Sync
              </Button>
            </div>
            <div className="space-y-2">
              {pending.map((p) => (
                <div key={p.local_id} className="flex items-center justify-between border rounded p-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium capitalize">{p.kind.replace("_", " ")}</div>
                    <div className="text-xs text-muted-foreground">{format(new Date(p.created_at), "MMM d, HH:mm")}</div>
                    {p.last_error && <div className="text-xs text-destructive mt-0.5 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />{p.last_error}</div>}
                  </div>
                  <Button size="sm" variant="ghost" onClick={async () => { await removeOp(p.local_id); refreshPending(); }}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ---------- Punch / Snag ---------- */
function PunchPanel({ projects, userId, onQueued, online }: { projects: ProjectLite[]; userId: string | null; onQueued: () => void; online: boolean }) {
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<"low" | "medium" | "high">("medium");
  const [photo, setPhoto] = useState<QueuedPhoto | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pickPhoto(f: File | null) {
    if (!f) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(f);
    setPreviewUrl(url);
    const { lat, lng } = await geolocate();
    setPhoto({ blob: f, name: f.name, lat, lng, captured_at: new Date().toISOString() });
  }

  async function submit() {
    if (!projectId) { toast.error("Pick a project"); return; }
    if (!title.trim()) { toast.error("Title required"); return; }
    setBusy(true);
    try {
      const payload: SnagPayload = {
        project_id: projectId, title: title.trim(),
        description: description.trim() || null, severity, assigned_to: null,
      };
      await enqueueOp("snag", payload, photo ? [photo] : []);
      toast.success(online ? "Saved — syncing" : "Saved offline");
      setTitle(""); setDescription(""); setSeverity("medium");
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPhoto(null); setPreviewUrl(null);
      onQueued();
    } finally { setBusy(false); }
  }

  return (
    <Card><CardContent className="p-4 space-y-3">
      <div>
        <Label>Project</Label>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
          <SelectContent>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.project_code ? `${p.project_code} — ` : ""}{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Title</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Eg. Water leak in basement-1" />
      </div>
      <div>
        <Label>Description</Label>
        <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <Label>Severity</Label>
        <div className="grid grid-cols-3 gap-2 mt-1">
          {(["low", "medium", "high"] as const).map((s) => (
            <Button key={s} type="button" size="sm"
              variant={severity === s ? "default" : "outline"}
              onClick={() => setSeverity(s)} className="capitalize">{s}</Button>
          ))}
        </div>
      </div>
      <div>
        <Label>Photo</Label>
        <div className="grid grid-cols-3 gap-2 mt-1">
          {previewUrl ? (
            <div className="relative aspect-square rounded-md overflow-hidden bg-muted col-span-1">
              <img src={previewUrl} className="w-full h-full object-cover" alt="" />
              <button onClick={() => { URL.revokeObjectURL(previewUrl); setPhoto(null); setPreviewUrl(null); }}
                className="absolute top-1 right-1 bg-background/80 rounded-full p-1"><Trash2 className="w-3 h-3" /></button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()}
              className="aspect-square rounded-md border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center text-muted-foreground">
              <Camera className="w-6 h-6" /><span className="text-[10px] mt-1">Add</span>
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
      </div>
      <Button onClick={submit} disabled={busy} className="w-full" size="lg">
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-2" />}
        {online ? "Submit" : "Save offline"}
      </Button>
      {!userId && <p className="text-[10px] text-muted-foreground text-center">Sign-in required to attribute author</p>}
    </CardContent></Card>
  );
}

/* ---------- RFI ---------- */
function RfiPanel({ projects, userId, onQueued, online }: { projects: ProjectLite[]; userId: string | null; onQueued: () => void; online: boolean }) {
  const [projectId, setProjectId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [photo, setPhoto] = useState<QueuedPhoto | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pickPhoto(f: File | null) {
    if (!f) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
    const { lat, lng } = await geolocate();
    setPhoto({ blob: f, name: f.name, lat, lng, captured_at: new Date().toISOString() });
  }

  async function submit() {
    if (!projectId) { toast.error("Pick a project"); return; }
    if (!subject.trim()) { toast.error("Subject required"); return; }
    setBusy(true);
    try {
      const payload: RfiPayload = {
        project_id: projectId, subject: subject.trim(),
        body: body.trim() || null, priority, raised_by: userId,
      };
      await enqueueOp("rfi", payload, photo ? [photo] : []);
      toast.success(online ? "RFI submitted" : "Saved offline");
      setSubject(""); setBody(""); setPriority("medium");
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPhoto(null); setPreviewUrl(null);
      onQueued();
    } finally { setBusy(false); }
  }

  return (
    <Card><CardContent className="p-4 space-y-3">
      <div>
        <Label>Project</Label>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
          <SelectContent>{projects.map((p) => (
            <SelectItem key={p.id} value={p.id}>{p.project_code ? `${p.project_code} — ` : ""}{p.name}</SelectItem>
          ))}</SelectContent>
        </Select>
      </div>
      <div>
        <Label>Subject</Label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Eg. Clarification on column rebar spacing — grid C5" />
      </div>
      <div>
        <Label>Details</Label>
        <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe the question / context" />
      </div>
      <div>
        <Label>Priority</Label>
        <div className="grid grid-cols-3 gap-2 mt-1">
          {(["low", "medium", "high"] as const).map((s) => (
            <Button key={s} type="button" size="sm"
              variant={priority === s ? "default" : "outline"}
              onClick={() => setPriority(s)} className="capitalize">{s}</Button>
          ))}
        </div>
      </div>
      <div>
        <Label>Photo (optional)</Label>
        <div className="grid grid-cols-3 gap-2 mt-1">
          {previewUrl ? (
            <div className="relative aspect-square rounded-md overflow-hidden bg-muted col-span-1">
              <img src={previewUrl} className="w-full h-full object-cover" alt="" />
              <button onClick={() => { URL.revokeObjectURL(previewUrl); setPhoto(null); setPreviewUrl(null); }}
                className="absolute top-1 right-1 bg-background/80 rounded-full p-1"><Trash2 className="w-3 h-3" /></button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()}
              className="aspect-square rounded-md border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center text-muted-foreground">
              <Camera className="w-6 h-6" /><span className="text-[10px] mt-1">Add</span>
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
        {photo?.lat != null && (
          <p className="text-[10px] text-muted-foreground mt-1">📍 Geo-tagged: {photo.lat.toFixed(5)}, {photo.lng?.toFixed(5)}</p>
        )}
      </div>
      <Button onClick={submit} disabled={busy} className="w-full" size="lg">
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-2" />}
        {online ? "Submit RFI" : "Save offline"}
      </Button>
    </CardContent></Card>
  );
}

/* ---------- Material Indent ---------- */
type IndentLine = { description: string; qty: string; uom: string };
function IndentPanel({ projects, userId, onQueued, online }: { projects: ProjectLite[]; userId: string | null; onQueued: () => void; online: boolean }) {
  const [projectId, setProjectId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<IndentLine[]>([{ description: "", qty: "", uom: "Nos" }]);
  const [busy, setBusy] = useState(false);

  function setLine(i: number, patch: Partial<IndentLine>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function submit() {
    if (!projectId) { toast.error("Pick a project"); return; }
    const cleaned = lines
      .map((l) => ({ description: l.description.trim(), qty: parseFloat(l.qty), uom: l.uom.trim() || null, target_rate: null }))
      .filter((l) => l.description && l.qty > 0);
    if (!cleaned.length) { toast.error("Add at least one item"); return; }
    setBusy(true);
    try {
      const payload: IndentPayload = { project_id: projectId, notes: notes.trim() || null, raised_by: userId, lines: cleaned };
      await enqueueOp("indent", payload);
      toast.success(online ? "Indent submitted" : "Saved offline");
      setNotes(""); setLines([{ description: "", qty: "", uom: "Nos" }]);
      onQueued();
    } finally { setBusy(false); }
  }

  return (
    <Card><CardContent className="p-4 space-y-3">
      <div>
        <Label>Project</Label>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
          <SelectContent>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.project_code ? `${p.project_code} — ` : ""}{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Items needed</Label>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-start">
            <Input className="col-span-6" placeholder="Item / spec" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
            <Input className="col-span-3" type="number" inputMode="decimal" placeholder="Qty" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} />
            <Input className="col-span-2" placeholder="UOM" value={l.uom} onChange={(e) => setLine(i, { uom: e.target.value })} />
            <Button className="col-span-1" size="icon" variant="ghost" onClick={() => setLines((ls) => ls.filter((_, x) => x !== i))} disabled={lines.length === 1}>
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, { description: "", qty: "", uom: "Nos" }])}>
          <Plus className="w-3 h-3 mr-1" /> Add line
        </Button>
      </div>
      <div>
        <Label>Notes</Label>
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Required by date / urgency" />
      </div>
      <Button onClick={submit} disabled={busy} className="w-full" size="lg">
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-2" />}
        {online ? "Submit indent" : "Save offline"}
      </Button>
    </CardContent></Card>
  );
}

/* ---------- RA Measurement entry ---------- */
type DraftBill = { id: string; bill_no: string; project_id: string; period_from: string | null; period_to: string | null; status: string };
type RaLine = { id: string; description: string; uom: string | null; previous_qty: number; this_qty: number; rate: number };

function MeasurePanel({ projects, onQueued, online }: { projects: ProjectLite[]; onQueued: () => void; online: boolean }) {
  const [projectId, setProjectId] = useState("");
  const [bills, setBills] = useState<DraftBill[]>([]);
  const [billId, setBillId] = useState("");
  const [lines, setLines] = useState<RaLine[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBills([]); setBillId(""); setLines([]); setEdits({});
    if (!projectId || !online) return;
    supabase.from("ra_bills").select("id, bill_no, project_id, period_from, period_to, status")
      .eq("project_id", projectId).in("status", ["draft", "submitted"])
      .order("bill_date", { ascending: false }).limit(20)
      .then(({ data }) => { if (data) setBills(data as DraftBill[]); });
  }, [projectId, online]);

  useEffect(() => {
    setLines([]); setEdits({});
    if (!billId || !online) return;
    setLoading(true);
    supabase.from("ra_bill_lines").select("id, description, uom, previous_qty, this_qty, rate")
      .eq("ra_bill_id", billId).order("sort_order")
      .then(({ data }) => { if (data) setLines(data as RaLine[]); setLoading(false); });
  }, [billId, online]);

  async function submit() {
    const entries = lines
      .map((l) => {
        const v = edits[l.id];
        if (v === undefined || v === "") return null;
        const this_qty = parseFloat(v);
        if (!isFinite(this_qty)) return null;
        return { line_id: l.id, this_qty, rate: l.rate, previous_qty: l.previous_qty };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (!entries.length) { toast.error("Enter at least one quantity"); return; }
    setBusy(true);
    try {
      const payload: RaMeasurePayload = { ra_bill_id: billId, entries };
      await enqueueOp("ra_measure", payload);
      toast.success(online ? "Measurements submitted" : "Saved offline");
      setEdits({});
      onQueued();
    } finally { setBusy(false); }
  }

  return (
    <Card><CardContent className="p-4 space-y-3">
      <div>
        <Label>Project</Label>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
          <SelectContent>{projects.map((p) => (
            <SelectItem key={p.id} value={p.id}>{p.project_code ? `${p.project_code} — ` : ""}{p.name}</SelectItem>
          ))}</SelectContent>
        </Select>
      </div>
      <div>
        <Label>RA Bill (draft / submitted)</Label>
        <Select value={billId} onValueChange={setBillId} disabled={!projectId || !bills.length}>
          <SelectTrigger><SelectValue placeholder={projectId ? (bills.length ? "Select bill" : "No editable bills") : "Pick project first"} /></SelectTrigger>
          <SelectContent>{bills.map((b) => (
            <SelectItem key={b.id} value={b.id}>{b.bill_no} — {b.status}</SelectItem>
          ))}</SelectContent>
        </Select>
      </div>
      {loading && <div className="flex justify-center py-4"><Loader2 className="w-4 h-4 animate-spin" /></div>}
      {!loading && lines.length > 0 && (
        <div className="space-y-2 max-h-[50vh] overflow-y-auto">
          {lines.map((l) => (
            <div key={l.id} className="border rounded p-2 text-sm space-y-1">
              <div className="font-medium line-clamp-2">{l.description}</div>
              <div className="text-xs text-muted-foreground">Prev: {l.previous_qty} {l.uom ?? ""} · Rate ₹{l.rate}</div>
              <Input type="number" inputMode="decimal" placeholder={`This period qty (${l.uom ?? ""})`}
                value={edits[l.id] ?? (l.this_qty || "")}
                onChange={(e) => setEdits((s) => ({ ...s, [l.id]: e.target.value }))} />
            </div>
          ))}
        </div>
      )}
      <Button onClick={submit} disabled={busy || !billId} className="w-full" size="lg">
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-2" />}
        {online ? "Submit measurements" : "Save offline"}
      </Button>
    </CardContent></Card>
  );
}

/* ---------- RA Approvals ---------- */
type SubmittedBill = { id: string; bill_no: string; project_id: string; bill_date: string; net_payable: number; status: string };
function ApprovePanel({ onQueued, online }: { onQueued: () => void; online: boolean }) {
  const [bills, setBills] = useState<SubmittedBill[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    if (!online) return;
    setLoading(true);
    supabase.from("ra_bills").select("id, bill_no, project_id, bill_date, net_payable, status")
      .eq("status", "submitted").order("bill_date", { ascending: false }).limit(50)
      .then(({ data }) => { if (data) setBills(data as SubmittedBill[]); setLoading(false); });
  }, [online]);

  useEffect(() => { refresh(); }, [refresh]);

  async function decide(b: SubmittedBill, decision: "approved" | "rejected") {
    const payload: RaApprovePayload = { ra_bill_id: b.id, decision, expected_status: b.status };
    await enqueueOp("ra_approve", payload);
    toast.success(online ? `Marked ${decision} — syncing` : "Saved offline");
    setBills((bs) => bs.filter((x) => x.id !== b.id));
    onQueued();
  }

  return (
    <Card><CardContent className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Submitted RA bills</h3>
        <Button size="sm" variant="ghost" onClick={refresh} disabled={!online || loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>
      {!online && <p className="text-xs text-muted-foreground">Approvals require an online refresh — connect to load latest list.</p>}
      {bills.length === 0 && online && !loading && <p className="text-sm text-muted-foreground py-4 text-center">No bills awaiting approval.</p>}
      <div className="space-y-2">
        {bills.map((b) => (
          <div key={b.id} className="border rounded p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium text-sm">{b.bill_no}</div>
                <div className="text-xs text-muted-foreground">{b.bill_date}</div>
              </div>
              <Badge variant="outline">₹{Number(b.net_payable).toLocaleString("en-IN")}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="outline" onClick={() => decide(b, "rejected")}><X className="w-3 h-3 mr-1" />Reject</Button>
              <Button size="sm" onClick={() => decide(b, "approved")}><Check className="w-3 h-3 mr-1" />Approve</Button>
            </div>
          </div>
        ))}
      </div>
    </CardContent></Card>
  );
}
