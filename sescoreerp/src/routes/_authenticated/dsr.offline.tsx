import { createFileRoute } from "@tanstack/react-router";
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
import { WifiOff, Wifi, CloudUpload, Camera, Trash2, Loader2, History, MapPin, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { queueReport, listPending, removePending, type PendingReport, type PendingPhoto } from "@/lib/offline-dsr";
import { cacheGet, cacheSet } from "@/lib/dsr-cache";
import { useBackgroundSync } from "@/hooks/use-background-sync";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/dsr/offline")({ component: OfflineDSRPage });

const TRADES = ["Mason", "Helper", "Electrician", "Carpenter", "Plumber", "Welder", "Supervisor"] as const;

type ProjectLite = { id: string; name: string; project_code: string | null; location: string | null };
type RecentDsr = { id: string; project_id: string; report_date: string; status: string; weather: string | null; work_done: string | null };

function OfflineDSRPage() {
  const { user } = useAuth();
  const { runSync } = useBackgroundSync();
  const [online, setOnline] = useState<boolean>(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [projects, setProjects] = useState<ProjectLite[]>([]);
  const [projectsCachedAt, setProjectsCachedAt] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentDsr[]>([]);
  const [recentCachedAt, setRecentCachedAt] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingReport[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const today = format(new Date(), "yyyy-MM-dd");
  const [projectId, setProjectId] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>(today);
  const [weather, setWeather] = useState<string>("");
  const [manpower, setManpower] = useState<Record<string, number>>({});
  const [workDone, setWorkDone] = useState<string>("");
  const [issues, setIssues] = useState<string>("");
  const [nextDay, setNextDay] = useState<string>("");
  const [photos, setPhotos] = useState<(PendingPhoto & { _previewUrl: string })[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Online status listener
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  const refreshPending = useCallback(async () => {
    setPending(await listPending());
  }, []);

  // Load projects + recent DSRs (cache-first, then refresh from network if online)
  const loadData = useCallback(async () => {
    if (!user) return;
    // 1. Read cache immediately
    const [pCache, rCache] = await Promise.all([
      cacheGet<ProjectLite[]>(user.id, "my_projects"),
      cacheGet<RecentDsr[]>(user.id, "my_recent_dsrs"),
    ]);
    if (pCache) { setProjects(pCache.value); setProjectsCachedAt(pCache.updated_at); }
    if (rCache) { setRecent(rCache.value); setRecentCachedAt(rCache.updated_at); }

    // 2. If online, refresh
    if (typeof navigator !== "undefined" && navigator.onLine) {
      const [{ data: ps }, { data: rs }] = await Promise.all([
        supabase.from("projects").select("id, name, project_code, location")
          .in("status", ["active", "in_progress" as any] as any).order("name").limit(100),
        supabase.from("daily_site_reports").select("id, project_id, report_date, status, weather, work_done")
          .eq("submitted_by", user.id).gte("report_date", format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd"))
          .order("report_date", { ascending: false }).limit(50),
      ]);
      if (ps) { setProjects(ps as any); await cacheSet(user.id, "my_projects", ps); setProjectsCachedAt(new Date().toISOString()); }
      if (rs) { setRecent(rs as any); await cacheSet(user.id, "my_recent_dsrs", rs); setRecentCachedAt(new Date().toISOString()); }
    }
  }, [user?.id]);

  useEffect(() => { loadData(); refreshPending(); }, [loadData, refreshPending]);

  // Refresh pending list when global sync emits
  useEffect(() => {
    const h = () => { refreshPending(); loadData(); };
    window.addEventListener("dsr-sync", h);
    return () => window.removeEventListener("dsr-sync", h);
  }, [refreshPending, loadData]);

  // Cleanup blob preview URLs
  useEffect(() => {
    return () => { photos.forEach((p) => URL.revokeObjectURL(p._previewUrl)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addPhotosFromInput(files: FileList | null) {
    if (!files) return;
    const next: (PendingPhoto & { _previewUrl: string })[] = [];
    Array.from(files).forEach((f) => {
      next.push({
        blob: f, name: f.name, lat: null, lng: null, accuracy: null,
        captured_at: new Date().toISOString(), _previewUrl: URL.createObjectURL(f),
      });
    });
    setPhotos((prev) => [...prev, ...next]);
    // Try to attach geolocation
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setPhotos((prev) => prev.map((p, i) =>
          i >= prev.length - next.length
            ? { ...p, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }
            : p
        ));
      }, () => {/* ignore */}, { maximumAge: 60_000, timeout: 5_000 });
    }
  }

  function removePhoto(idx: number) {
    setPhotos((prev) => {
      const p = prev[idx];
      if (p) URL.revokeObjectURL(p._previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  }

  function resetForm() {
    photos.forEach((p) => URL.revokeObjectURL(p._previewUrl));
    setPhotos([]); setWeather(""); setManpower({}); setWorkDone(""); setIssues(""); setNextDay("");
    setReportDate(today);
  }

  async function submit() {
    if (!projectId) { toast.error("Pick a project"); return; }
    if (!reportDate) { toast.error("Pick a date"); return; }
    setSubmitting(true);
    try {
      await queueReport({
        project_id: projectId,
        report_date: reportDate,
        weather: weather || null,
        manpower,
        work_done: workDone || null,
        issues: issues || null,
        next_day_plan: nextDay || null,
        status: "submitted",
        submitted_by: user?.id ?? null,
        photos: photos.map(({ _previewUrl, ...p }) => p),
      });
      toast.success(navigator.onLine ? "Saved — syncing now" : "Saved offline — will sync when online");
      resetForm();
      await refreshPending();
      if (navigator.onLine) await runSync();
    } catch (e: any) {
      toast.error(e?.message || "Failed to save");
    } finally {
      setSubmitting(false);
    }
  }

  async function discardPending(local_id: string) {
    await removePending(local_id);
    await refreshPending();
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-24">
      {/* Sticky status bar */}
      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-background/95 backdrop-blur border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold">Daily Site Report</h1>
          {online ? (
            <Badge variant="outline" className="gap-1"><Wifi className="w-3 h-3 text-emerald-500" /> Online</Badge>
          ) : (
            <Badge variant="outline" className="gap-1"><WifiOff className="w-3 h-3 text-amber-500" /> Offline</Badge>
          )}
        </div>
        {pending.length > 0 && (
          <Button size="sm" variant="outline" onClick={runSync} disabled={!online}>
            <CloudUpload className="w-4 h-4 mr-1" /> {pending.length} queued
          </Button>
        )}
      </div>

      {/* Compose form */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.project_code ? `${p.project_code} — ` : ""}{p.name}
                    </SelectItem>
                  ))}
                  {projects.length === 0 && <div className="px-2 py-3 text-xs text-muted-foreground">No projects cached. Open this page online once to cache them.</div>}
                </SelectContent>
              </Select>
              {projectsCachedAt && !online && (
                <p className="text-[10px] text-muted-foreground mt-1">Cached {new Date(projectsCachedAt).toLocaleString()}</p>
              )}
            </div>
            <div>
              <Label>Date</Label>
              <Input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
            </div>
            <div>
              <Label>Weather</Label>
              <Input placeholder="Sunny / Rain / Hot" value={weather} onChange={(e) => setWeather(e.target.value)} />
            </div>
          </div>

          <div>
            <Label>Manpower</Label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {TRADES.map((t) => (
                <div key={t}>
                  <Input
                    type="number" min={0} placeholder={t}
                    value={manpower[t] ?? ""}
                    onChange={(e) => setManpower((m) => ({ ...m, [t]: parseInt(e.target.value) || 0 }))}
                  />
                  <div className="text-[10px] text-muted-foreground mt-0.5 text-center">{t}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label>Work done today</Label>
            <Textarea rows={3} value={workDone} onChange={(e) => setWorkDone(e.target.value)} />
          </div>
          <div>
            <Label>Issues / safety observations</Label>
            <Textarea rows={2} value={issues} onChange={(e) => setIssues(e.target.value)} />
          </div>
          <div>
            <Label>Next-day plan</Label>
            <Textarea rows={2} value={nextDay} onChange={(e) => setNextDay(e.target.value)} />
          </div>

          {/* Photos */}
          <div>
            <Label>Photos</Label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {photos.map((p, i) => (
                <div key={i} className="relative aspect-square rounded-md overflow-hidden bg-muted">
                  <img src={p._previewUrl} className="w-full h-full object-cover" alt="" />
                  <button
                    onClick={() => removePhoto(i)}
                    className="absolute top-1 right-1 bg-background/80 rounded-full p-1"
                    aria-label="Remove photo"
                  ><Trash2 className="w-3 h-3" /></button>
                  {p.lat != null && (
                    <div className="absolute bottom-1 left-1 right-1 text-[9px] bg-background/80 rounded px-1 flex items-center gap-0.5">
                      <MapPin className="w-2.5 h-2.5" /> {p.lat.toFixed(4)}, {p.lng?.toFixed(4)}
                    </div>
                  )}
                </div>
              ))}
              <button
                onClick={() => fileRef.current?.click()}
                className="aspect-square rounded-md border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50"
              >
                <Camera className="w-6 h-6" />
                <span className="text-[10px] mt-1">Add</span>
              </button>
            </div>
            <input
              ref={fileRef} type="file" accept="image/*" capture="environment" multiple
              className="hidden" onChange={(e) => addPhotosFromInput(e.target.files)}
            />
          </div>

          <Button onClick={submit} disabled={submitting} className="w-full" size="lg">
            {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-2" />}
            {online ? "Submit & sync" : "Save offline"}
          </Button>
        </CardContent>
      </Card>

      {/* Pending queue */}
      {pending.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold">Queued reports ({pending.length})</h2>
              <Button size="sm" variant="ghost" onClick={runSync} disabled={!online}>
                <RefreshCw className="w-4 h-4 mr-1" /> Sync now
              </Button>
            </div>
            <div className="space-y-2">
              {pending.map((p) => {
                const proj = projects.find((x) => x.id === p.project_id);
                return (
                  <div key={p.local_id} className="flex items-center justify-between border rounded p-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{proj?.name || p.project_id.slice(0, 8)}</div>
                      <div className="text-xs text-muted-foreground">{p.report_date} • {p.photos.length} photo(s)</div>
                      {p.last_error && <div className="text-xs text-destructive mt-0.5">{p.last_error}</div>}
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => discardPending(p.local_id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent submissions (cached) */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold flex items-center gap-2"><History className="w-4 h-4" /> My last 7 days</h2>
            {recentCachedAt && <span className="text-[10px] text-muted-foreground">Cached {new Date(recentCachedAt).toLocaleString()}</span>}
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent reports.</p>
          ) : (
            <div className="space-y-2">
              {recent.map((r) => {
                const proj = projects.find((x) => x.id === r.project_id);
                return (
                  <div key={r.id} className="border rounded p-2 text-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-medium truncate">{proj?.name || r.project_id.slice(0, 8)}</div>
                      <Badge variant="outline" className="text-[10px]">{r.status}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">{r.report_date} {r.weather ? `• ${r.weather}` : ""}</div>
                    {r.work_done && <div className="text-xs mt-1 line-clamp-2">{r.work_done}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
