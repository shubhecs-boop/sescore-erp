import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Plus, CloudSun, Users, Trash2, MapPin, AlertTriangle, Camera, Loader2, WifiOff, Wifi, RefreshCw, CloudUpload } from "lucide-react";
import { toast } from "sonner";
import { queueReport, listPending, type PendingReport, type PendingPhoto } from "@/lib/offline-dsr";
import { syncAll, resolveConflict, type SyncOutcome, type ConflictResolution } from "@/lib/dsr-sync";

export const Route = createFileRoute("/_authenticated/projects/$projectId/dsr")({ component: DSRPage });

const STATUSES = ["draft", "submitted", "approved", "rework"] as const;
const TRADES = ["Mason", "Helper", "Electrician", "Carpenter", "Plumber", "Welder", "Supervisor"] as const;

type Photo = {
  path?: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  captured_at: string;
  // Local-only fields used while offline / pre-save
  _blob?: Blob;
  _name?: string;
  _previewUrl?: string;
};

function DSRPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const { hasRole } = useAuth();
  const canApprove = hasRole(["super_admin", "admin", "project_manager"]);
  const canEdit = hasRole(["super_admin", "admin", "project_manager", "site_engineer"]);

  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [online, setOnline] = useState<boolean>(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [pending, setPending] = useState<PendingReport[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [conflict, setConflict] = useState<{ pending: PendingReport; serverRow: any } | null>(null);

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["dsr", projectId],
    queryFn: async () => (await supabase.from("daily_site_reports").select("*").eq("project_id", projectId).order("report_date", { ascending: false })).data ?? [],
  });

  const refreshPending = useCallback(async () => {
    setPending(await listPending(projectId));
  }, [projectId]);

  useEffect(() => { refreshPending(); }, [refreshPending]);

  // Resolve signed URLs for current edit's already-uploaded photos
  useEffect(() => {
    const photos: Photo[] = edit?.photos ?? [];
    const remote = photos.filter((p) => p.path);
    if (!remote.length) { setPhotoUrls({}); return; }
    let cancel = false;
    (async () => {
      const entries: [string, string][] = [];
      for (const p of remote) {
        const { data } = await supabase.storage.from("documents").createSignedUrl(p.path!, 60 * 30);
        if (data?.signedUrl) entries.push([p.path!, data.signedUrl]);
      }
      if (!cancel) setPhotoUrls(Object.fromEntries(entries));
    })();
    return () => { cancel = true; };
  }, [edit?.photos]);

  // Revoke object URLs when drawer closes
  useEffect(() => {
    if (!open && edit) {
      (edit.photos as Photo[] | undefined)?.forEach((p) => p._previewUrl && URL.revokeObjectURL(p._previewUrl));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Online/offline tracking + auto-sync on reconnect
  useEffect(() => {
    const onUp = () => { setOnline(true); runSync("auto"); };
    const onDown = () => setOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => { window.removeEventListener("online", onUp); window.removeEventListener("offline", onDown); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Try one auto-sync on mount if anything is pending and we're online
  useEffect(() => {
    if (online && pending.length > 0) runSync("auto");
  }, [online, pending.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function openNew() {
    setEdit({
      report_date: new Date().toISOString().slice(0, 10),
      weather: "Clear",
      manpower: {},
      status: "submitted",
      photos: [] as Photo[],
    });
    setOpen(true);
  }

  async function runSync(mode: "manual" | "auto") {
    if (syncing) return;
    setSyncing(true);
    try {
      const outcomes = await syncAll(projectId);
      const ok = outcomes.filter((o) => o.status === "synced").length;
      const conflicts = outcomes.filter((o): o is Extract<SyncOutcome, { status: "conflict" }> => o.status === "conflict");
      const errs = outcomes.filter((o) => o.status === "error");
      if (ok > 0) toast.success(`Synced ${ok} offline report${ok > 1 ? "s" : ""}`);
      if (errs.length > 0 && mode === "manual") toast.error(`${errs.length} report${errs.length > 1 ? "s" : ""} failed to sync — will retry`);
      if (conflicts.length > 0) setConflict({ pending: conflicts[0].pending, serverRow: conflicts[0].serverRow });
      await refreshPending();
      qc.invalidateQueries({ queryKey: ["dsr", projectId] });
    } finally {
      setSyncing(false);
    }
  }

  async function handleResolveConflict(resolution: ConflictResolution) {
    if (!conflict) return;
    setSyncing(true);
    try {
      const outcome = await resolveConflict(conflict.pending, conflict.serverRow, resolution);
      if (outcome.status === "synced") toast.success("Conflict resolved");
      else if (outcome.status === "error") toast.error(outcome.error);
      setConflict(null);
      await refreshPending();
      qc.invalidateQueries({ queryKey: ["dsr", projectId] });
      // Continue with remaining pending items
      const remaining = await listPending(projectId);
      if (remaining.length > 0) runSync("auto");
    } finally {
      setSyncing(false);
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.report_date) throw new Error("Report date is required");
      if (!edit.work_done?.trim()) throw new Error("Please describe the work done today");
      const photos: Photo[] = edit.photos ?? [];

      // Editing an existing server-side report: online path only (no offline edits to existing rows)
      if (edit.id) {
        if (!navigator.onLine) throw new Error("You're offline — edits to existing reports require a connection");
        const { data: { user } } = await supabase.auth.getUser();
        // Upload any pending blobs (rare on edits, but supported)
        const finalPhotos: any[] = [];
        for (const p of photos) {
          if (p.path) { finalPhotos.push({ path: p.path, lat: p.lat, lng: p.lng, accuracy: p.accuracy, captured_at: p.captured_at }); continue; }
          if (!p._blob) continue;
          const safe = (p._name || "photo.jpg").replace(/[^\w.\-]+/g, "_");
          const path = `dsr/${projectId}/${Date.now()}-${safe}`;
          const { error } = await supabase.storage.from("documents").upload(path, p._blob, { upsert: false });
          if (error) throw error;
          finalPhotos.push({ path, lat: p.lat, lng: p.lng, accuracy: p.accuracy, captured_at: p.captured_at });
        }
        const payload = {
          report_date: edit.report_date, weather: edit.weather, manpower: edit.manpower ?? {},
          work_done: edit.work_done, issues: edit.issues, next_day_plan: edit.next_day_plan,
          status: edit.status, submitted_by: edit.submitted_by ?? user?.id,
          photos: finalPhotos, photo_paths: finalPhotos.map((p) => p.path),
        };
        const { error } = await supabase.from("daily_site_reports").update(payload).eq("id", edit.id);
        if (error) throw error;
        return { mode: "online" as const };
      }

      // New report — try online; on failure or offline, queue to IndexedDB
      const pendingPhotos: PendingPhoto[] = photos
        .filter((p) => p._blob)
        .map((p) => ({ blob: p._blob!, name: p._name || "photo.jpg", lat: p.lat, lng: p.lng, accuracy: p.accuracy, captured_at: p.captured_at }));

      const tryOnline = navigator.onLine;
      if (tryOnline) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          const finalPhotos: any[] = [];
          for (const p of pendingPhotos) {
            const safe = p.name.replace(/[^\w.\-]+/g, "_");
            const path = `dsr/${projectId}/${Date.now()}-${safe}`;
            const { error } = await supabase.storage.from("documents").upload(path, p.blob, { upsert: false });
            if (error) throw error;
            finalPhotos.push({ path, lat: p.lat, lng: p.lng, accuracy: p.accuracy, captured_at: p.captured_at });
          }
          const payload = {
            project_id: projectId, report_date: edit.report_date, weather: edit.weather,
            manpower: edit.manpower ?? {}, work_done: edit.work_done, issues: edit.issues,
            next_day_plan: edit.next_day_plan, status: edit.status ?? "submitted",
            submitted_by: user?.id, photos: finalPhotos, photo_paths: finalPhotos.map((p) => p.path),
          };
          const { error } = await supabase.from("daily_site_reports").insert(payload);
          if (error) throw error;
          return { mode: "online" as const };
        } catch (e: any) {
          // Network or storage failure — fall through and queue locally
          await queueReport({
            project_id: projectId, report_date: edit.report_date, weather: edit.weather,
            manpower: edit.manpower ?? {}, work_done: edit.work_done, issues: edit.issues,
            next_day_plan: edit.next_day_plan, status: edit.status ?? "submitted",
            photos: pendingPhotos,
          });
          return { mode: "queued" as const, reason: e?.message ?? "network error" };
        }
      }

      // Offline path
      await queueReport({
        project_id: projectId, report_date: edit.report_date, weather: edit.weather,
        manpower: edit.manpower ?? {}, work_done: edit.work_done, issues: edit.issues,
        next_day_plan: edit.next_day_plan, status: edit.status ?? "submitted",
        photos: pendingPhotos,
      });
      return { mode: "queued" as const };
    },
    onSuccess: async (res) => {
      if (res.mode === "online") toast.success(edit?.id ? "Report saved" : "Submitted for PM approval");
      else toast.info("Saved offline — will sync when you're back online");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["dsr", projectId] });
      await refreshPending();
    },
    onError: (e: any) => toast.error(e.message),
  });

  function getCurrentPosition(): Promise<GeolocationPosition | null> {
    return new Promise((resolve) => {
      if (!("geolocation" in navigator)) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 },
      );
    });
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    try {
      const pos = await getCurrentPosition();
      if (!pos) toast.warning("Location unavailable — photos will be saved without geo-tag");
      const lat = pos?.coords.latitude ?? null;
      const lng = pos?.coords.longitude ?? null;
      const acc = pos?.coords.accuracy ?? null;

      const newPhotos: Photo[] = [...((edit.photos as Photo[]) ?? [])];
      for (const file of Array.from(files)) {
        newPhotos.push({
          _blob: file,
          _name: file.name,
          _previewUrl: URL.createObjectURL(file),
          lat, lng, accuracy: acc, captured_at: new Date().toISOString(),
        });
      }
      setEdit({ ...edit, photos: newPhotos });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function approve(r: any, action: "approved" | "rework") {
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("daily_site_reports")
      .update({ status: action, approved_by: action === "approved" ? user?.id : null })
      .eq("id", r.id);
    if (error) toast.error(error.message);
    else { toast.success(action === "approved" ? "Approved" : "Sent back for rework"); qc.invalidateQueries({ queryKey: ["dsr", projectId] }); }
  }

  function totalManpower(mp: any) {
    if (!mp) return 0;
    return Object.values(mp as Record<string, number>).reduce((s, v) => s + Number(v || 0), 0);
  }

  const photos: Photo[] = edit?.photos ?? [];
  const geoTagged = photos.filter((p) => p.lat != null && p.lng != null).length;

  const summary = (() => {
    const list = reports as any[];
    const pendingReview = list.filter((r) => r.status === "submitted").length;
    const rework = list.filter((r) => r.status === "rework").length;
    const today = new Date().toISOString().slice(0, 10);
    const todayLogged = list.some((r) => r.report_date === today) || pending.some((p) => p.report_date === today);
    return { count: list.length, pendingReview, rework, todayLogged };
  })();

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Reports: <span className="font-semibold text-foreground">{summary.count}</span></span>
          {canApprove && summary.pendingReview > 0 && (
            <span className="text-muted-foreground">Pending review: <span className="font-semibold text-amber-600">{summary.pendingReview}</span></span>
          )}
          {summary.rework > 0 && (
            <span className="text-muted-foreground">Rework: <span className="font-semibold text-destructive">{summary.rework}</span></span>
          )}
          {!summary.todayLogged && canEdit && (
            <span className="text-amber-600 font-medium">Today not logged yet</span>
          )}
          <span className={`flex items-center gap-1 ${online ? "text-emerald-600" : "text-amber-600"}`}>
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {online ? "Online" : "Offline"}
          </span>
          {pending.length > 0 && (
            <span className="text-muted-foreground">
              Pending sync: <span className="font-semibold text-amber-600">{pending.length}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {pending.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => runSync("manual")} disabled={!online || syncing}>
              {syncing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
              Sync now
            </Button>
          )}
          {canEdit && <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New Site Report</Button>}
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading site reports…
        </div>
      ) : (
        <div className="grid gap-2">
          {/* Pending (offline-queued) reports — shown first */}
          {pending.map((p) => (
            <Card key={p.local_id} className="border-amber-500/40 bg-amber-500/5">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{p.report_date}</span>
                      <Badge variant="outline" className="border-amber-500 text-amber-700">
                        <CloudUpload className="h-3 w-3 mr-1" /> Pending sync
                      </Badge>
                      <Badge variant="secondary"><Users className="h-3 w-3 mr-1" />{totalManpower(p.manpower)}</Badge>
                      {p.photos.length > 0 && (
                        <Badge variant="outline"><Camera className="h-3 w-3 mr-1" /> {p.photos.length}</Badge>
                      )}
                    </div>
                    <div className="text-sm mt-1 line-clamp-2">{p.work_done || "—"}</div>
                    {p.last_error && (
                      <div className="text-xs text-destructive mt-1 flex items-start gap-1">
                        <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" /> {p.last_error}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {(reports as any[]).map((r) => (
            <Card key={r.id} className="cursor-pointer hover:bg-accent/30 transition-colors" onClick={() => { setEdit({ ...r, photos: r.photos ?? [] }); setOpen(true); }}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{r.report_date}</span>
                      <Badge variant={r.status === "approved" ? "default" : r.status === "rework" ? "destructive" : "outline"} className="capitalize">{r.status}</Badge>
                      <Badge variant="secondary"><CloudSun className="h-3 w-3 mr-1" />{r.weather || "—"}</Badge>
                      <Badge variant="secondary"><Users className="h-3 w-3 mr-1" />{totalManpower(r.manpower)}</Badge>
                      {Array.isArray(r.photos) && r.photos.length > 0 && (
                        <Badge variant="outline">
                          <Camera className="h-3 w-3 mr-1" /> {r.photos.length}
                          {r.photos.some((p: any) => p?.lat != null) && <MapPin className="h-3 w-3 ml-1 text-emerald-600" />}
                        </Badge>
                      )}
                    </div>
                    <div className="text-sm mt-1 line-clamp-2">{r.work_done || "—"}</div>
                    {r.issues && <div className="text-xs text-amber-600 mt-1 flex items-start gap-1"><AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" /> {r.issues}</div>}
                  </div>
                  {canApprove && r.status === "submitted" && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <Button size="sm" onClick={(e) => { e.stopPropagation(); approve(r, "approved"); }}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); approve(r, "rework"); }}>Rework</Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {!reports.length && pending.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <CloudSun className="h-8 w-8 mb-2 opacity-50" />
              <div className="text-sm">No site reports yet</div>
              {canEdit && <div className="text-xs mt-1">Log today's manpower, photos and progress — works offline too</div>}
            </div>
          )}
        </div>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Site Report" : "New Site Report"}</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-4">
                {!online && (
                  <div className="flex items-center gap-2 text-xs bg-amber-500/10 border border-amber-500/30 rounded p-2 text-amber-700">
                    <WifiOff className="h-4 w-4" /> You're offline. This report will be saved locally and uploaded when you reconnect.
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date *</Label><Input type="date" value={edit.report_date} onChange={(e) => setEdit({ ...edit, report_date: e.target.value })} /></div>
                  <div><Label>Weather</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2" value={edit.weather ?? ""} onChange={(e) => setEdit({ ...edit, weather: e.target.value })}>
                      {["Clear", "Cloudy", "Rainy", "Hot", "Cold", "Stormy"].map((w) => <option key={w}>{w}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <Label>Status</Label>
                    <select
                      className="w-full h-9 rounded-md border bg-background px-2"
                      value={edit.status}
                      onChange={(e) => setEdit({ ...edit, status: e.target.value })}
                      disabled={!canApprove && (edit.status === "approved" || edit.status === "rework")}
                    >
                      {STATUSES.filter((s) => canApprove || s !== "approved").map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <Label>Manpower (by trade)</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1">
                    {TRADES.map((t) => (
                      <div key={t} className="flex items-center gap-2">
                        <span className="text-xs w-20">{t}</span>
                        <Input type="number" min={0} className="h-8" value={edit.manpower?.[t] ?? 0} onChange={(e) => setEdit({ ...edit, manpower: { ...edit.manpower, [t]: Number(e.target.value) } })} />
                      </div>
                    ))}
                  </div>
                  <div className="text-right text-sm mt-2">Total on site: <span className="font-semibold">{totalManpower(edit.manpower)}</span></div>
                </div>

                <div><Label>Work Done Today</Label><textarea className="w-full min-h-24 rounded-md border bg-background p-2" value={edit.work_done ?? ""} onChange={(e) => setEdit({ ...edit, work_done: e.target.value })} placeholder="Activities, areas, quantities…" /></div>
                <div><Label>Issues / Delays</Label><textarea className="w-full min-h-16 rounded-md border bg-background p-2" value={edit.issues ?? ""} onChange={(e) => setEdit({ ...edit, issues: e.target.value })} placeholder="Material shortages, weather, RFI pending…" /></div>
                <div><Label>Plan for Next Day</Label><textarea className="w-full min-h-16 rounded-md border bg-background p-2" value={edit.next_day_plan ?? ""} onChange={(e) => setEdit({ ...edit, next_day_plan: e.target.value })} /></div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Label className="flex items-center gap-2">
                      <Camera className="h-4 w-4" /> Site Photos
                      {photos.length > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {photos.length} photo · {geoTagged} geo-tagged
                        </span>
                      )}
                    </Label>
                    {uploading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  </div>
                  <Input type="file" accept="image/*" multiple capture="environment" onChange={handlePhotoUpload} disabled={uploading} />
                  <p className="text-[11px] text-muted-foreground mt-1">Photos are kept on-device until the report is saved — works without a connection.</p>
                  {photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                      {photos.map((p, i) => {
                        const src = p._previewUrl ?? (p.path ? photoUrls[p.path] : undefined);
                        return (
                        <div key={i} className="relative rounded-md overflow-hidden border bg-muted group">
                          {src ? (
                            <img src={src} alt={`Site photo ${i + 1}`} className="w-full h-28 object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-28 flex items-center justify-center text-xs text-muted-foreground">Loading…</div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent text-[10px] text-white p-1 space-y-0.5">
                            {p.lat != null && p.lng != null ? (
                              <a
                                href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-1 underline"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <MapPin className="h-3 w-3" /> {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
                                {p.accuracy ? <span className="opacity-75">±{Math.round(p.accuracy)}m</span> : null}
                              </a>
                            ) : (
                              <div className="text-amber-300">No geo-tag</div>
                            )}
                            <div className="opacity-75">{new Date(p.captured_at).toLocaleString()}</div>
                          </div>
                          <button
                            type="button"
                            className="absolute top-1 right-1 bg-black/60 hover:bg-destructive text-white rounded p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm("Remove this photo from the report?")) {
                                if (p._previewUrl) URL.revokeObjectURL(p._previewUrl);
                                setEdit({ ...edit, photos: photos.filter((_, j) => j !== i) });
                              }
                            }}
                            title="Remove photo"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );})}
                    </div>
                  )}
                </div>

                {edit.id && edit.approved_by && (
                  <div className="text-xs text-muted-foreground border-t pt-2">
                    Approved by PM · last updated {new Date(edit.updated_at).toLocaleString()}
                  </div>
                )}
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            {canEdit && (
              <Button onClick={() => save.mutate()} disabled={save.isPending || uploading}>
                {save.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                {edit?.id ? "Save" : (online ? "Submit for approval" : "Save offline")}
              </Button>
            )}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Conflict resolution */}
      <Dialog open={!!conflict} onOpenChange={(o) => !o && setConflict(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sync conflict on {conflict?.pending.report_date}</DialogTitle>
            <DialogDescription>
              A site report for this date already exists on the server (last updated{" "}
              {conflict?.serverRow?.updated_at ? new Date(conflict.serverRow.updated_at).toLocaleString() : "—"}).
              Choose how to resolve your offline submission.
            </DialogDescription>
          </DialogHeader>
          <div className="text-xs text-muted-foreground space-y-1">
            <div>Your offline copy: {conflict?.pending.photos.length ?? 0} photo(s), edited {conflict ? new Date(conflict.pending.client_updated_at).toLocaleString() : ""}</div>
            <div>Server copy: {Array.isArray(conflict?.serverRow?.photos) ? conflict?.serverRow.photos.length : 0} photo(s)</div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2 flex-wrap">
            <Button variant="ghost" onClick={() => handleResolveConflict("keep_server")} disabled={syncing}>Discard mine</Button>
            <Button variant="outline" onClick={() => handleResolveConflict("merge_photos")} disabled={syncing}>Merge photos into server copy</Button>
            <Button variant="destructive" onClick={() => handleResolveConflict("replace")} disabled={syncing}>Replace server copy with mine</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
