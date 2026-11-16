import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Camera, MapPin, Loader2, Calendar, Hammer, X, Download, Filter } from "lucide-react";

export const Route = createFileRoute("/_authenticated/projects/$projectId/gallery")({ component: GalleryPage });

type DSRPhoto = { path: string; lat: number | null; lng: number | null; accuracy: number | null; captured_at: string };

function GalleryPage() {
  const { projectId } = Route.useParams();
  const [woFilter, setWoFilter] = useState<string>("all");
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [lightbox, setLightbox] = useState<{ src: string; meta: any } | null>(null);

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["gallery-dsr", projectId],
    queryFn: async () =>
      (await supabase
        .from("daily_site_reports")
        .select("id, report_date, work_done, photos, status")
        .eq("project_id", projectId)
        .order("report_date", { ascending: false })
      ).data ?? [],
  });

  const { data: workOrders = [] } = useQuery({
    queryKey: ["gallery-wos", projectId],
    queryFn: async () =>
      (await supabase
        .from("work_orders")
        .select("id, wo_no, scope, contractor, start_date, end_date, status")
        .eq("project_id", projectId)
        .order("start_date", { ascending: false })
      ).data ?? [],
  });

  // Auto-derive WO assignment for each DSR by date-range overlap.
  const wosByDate = useMemo(() => {
    const map: Record<string, any[]> = {};
    for (const r of reports as any[]) {
      const d = r.report_date as string;
      const matched = (workOrders as any[]).filter((w) => {
        if (!d) return false;
        const after = !w.start_date || d >= w.start_date;
        const before = !w.end_date || d <= w.end_date;
        return after && before;
      });
      map[r.id] = matched;
    }
    return map;
  }, [reports, workOrders]);

  // Flatten photos with attached metadata
  type Item = { path: string; photo: DSRPhoto; report: any; wos: any[] };
  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    for (const r of reports as any[]) {
      const photos: DSRPhoto[] = Array.isArray(r.photos) ? r.photos : [];
      for (const p of photos) {
        if (!p?.path) continue;
        out.push({ path: p.path, photo: p, report: r, wos: wosByDate[r.id] ?? [] });
      }
    }
    return out;
  }, [reports, wosByDate]);

  // Apply WO filter
  const filtered = useMemo(() => {
    if (woFilter === "all") return items;
    if (woFilter === "unassigned") return items.filter((i) => i.wos.length === 0);
    return items.filter((i) => i.wos.some((w) => w.id === woFilter));
  }, [items, woFilter]);

  // Group by date desc → then by WO bucket
  const grouped = useMemo(() => {
    const byDate: Record<string, Item[]> = {};
    for (const it of filtered) {
      const d = it.report.report_date ?? "Unknown date";
      (byDate[d] ??= []).push(it);
    }
    const dates = Object.keys(byDate).sort((a, b) => (a < b ? 1 : -1));
    return dates.map((date) => {
      const dayItems = byDate[date];
      // sub-group by WO id (or "unassigned"); a photo with multiple WOs appears in each
      const byWo: Record<string, { wo: any | null; items: Item[] }> = {};
      for (const it of dayItems) {
        if (it.wos.length === 0) {
          (byWo["__none__"] ??= { wo: null, items: [] }).items.push(it);
        } else {
          for (const w of it.wos) {
            (byWo[w.id] ??= { wo: w, items: [] }).items.push(it);
          }
        }
      }
      return { date, buckets: Object.values(byWo) };
    });
  }, [filtered]);

  // Resolve signed URLs in batches for currently filtered items
  useEffect(() => {
    let cancel = false;
    const missing = filtered.map((i) => i.path).filter((p) => !signed[p]);
    if (!missing.length) return;
    (async () => {
      // Supabase supports createSignedUrls(paths, expires)
      const { data } = await supabase.storage.from("documents").createSignedUrls(missing, 60 * 30);
      if (cancel || !data) return;
      const next: Record<string, string> = { ...signed };
      for (const row of data) if (row.path && row.signedUrl) next[row.path] = row.signedUrl;
      setSigned(next);
    })();
    return () => { cancel = true; };
  }, [filtered]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Photos: <span className="font-semibold text-foreground">{items.length}</span></span>
          <span className="text-muted-foreground">Days: <span className="font-semibold text-foreground">{grouped.length}</span></span>
          <span className="text-muted-foreground">Work Orders: <span className="font-semibold text-foreground">{(workOrders as any[]).length}</span></span>
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={woFilter}
            onChange={(e) => setWoFilter(e.target.value)}
          >
            <option value="all">All work orders</option>
            <option value="unassigned">Unassigned (no active WO)</option>
            {(workOrders as any[]).map((w) => (
              <option key={w.id} value={w.id}>{w.wo_no} — {w.contractor || w.scope || "WO"}</option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading photos…
        </div>
      ) : grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground">
          <Camera className="h-8 w-8 mb-2 opacity-50" />
          <div className="text-sm">No photos yet</div>
          <div className="text-xs mt-1">Photos uploaded in Daily Site Reports appear here, auto-grouped by date and active work order.</div>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(({ date, buckets }) => (
            <section key={date}>
              <div className="flex items-center gap-2 mb-2 sticky top-0 bg-background/90 backdrop-blur py-1 z-10">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">{date}</h3>
                <span className="text-xs text-muted-foreground">
                  · {buckets.reduce((s, b) => s + b.items.length, 0)} photo(s)
                </span>
              </div>
              <div className="space-y-4">
                {buckets.map((b, bi) => (
                  <div key={b.wo?.id ?? `none-${bi}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <Hammer className="h-3.5 w-3.5 text-muted-foreground" />
                      {b.wo ? (
                        <Badge variant="outline" className="text-xs">
                          {b.wo.wo_no}{b.wo.contractor ? ` · ${b.wo.contractor}` : ""}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Unassigned</Badge>
                      )}
                      <span className="text-[11px] text-muted-foreground">{b.items.length} photo(s)</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                      {b.items.map((it, i) => {
                        const src = signed[it.path];
                        return (
                          <button
                            key={`${it.path}-${i}`}
                            type="button"
                            className="relative rounded-md overflow-hidden border bg-muted group text-left"
                            onClick={() => src && setLightbox({ src, meta: it })}
                          >
                            {src ? (
                              <img src={src} alt={`Site photo ${it.report.report_date}`} loading="lazy" className="w-full h-32 object-cover transition-transform group-hover:scale-105" />
                            ) : (
                              <div className="w-full h-32 flex items-center justify-center text-xs text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent text-[10px] text-white p-1">
                              {it.photo.lat != null && it.photo.lng != null ? (
                                <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {it.photo.lat.toFixed(3)},{it.photo.lng.toFixed(3)}</span>
                              ) : (
                                <span className="text-amber-300">No geo-tag</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {lightbox && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setLightbox(null)}>
          <Button
            size="icon"
            variant="ghost"
            className="absolute top-4 right-4 text-white hover:bg-white/10"
            onClick={(e) => { e.stopPropagation(); setLightbox(null); }}
          >
            <X className="h-5 w-5" />
          </Button>
          <div className="max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
            <img src={lightbox.src} alt="Site photo" className="w-full max-h-[80vh] object-contain rounded" />
            <div className="text-white text-xs mt-3 flex items-center justify-between flex-wrap gap-2">
              <div className="space-y-0.5">
                <div className="font-semibold">{lightbox.meta.report.report_date}</div>
                <div className="opacity-75 line-clamp-2">{lightbox.meta.report.work_done || "—"}</div>
                {lightbox.meta.photo.lat != null && lightbox.meta.photo.lng != null && (
                  <a
                    href={`https://www.google.com/maps?q=${lightbox.meta.photo.lat},${lightbox.meta.photo.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 underline opacity-90"
                  >
                    <MapPin className="h-3 w-3" />
                    {lightbox.meta.photo.lat.toFixed(5)}, {lightbox.meta.photo.lng.toFixed(5)}
                    {lightbox.meta.photo.accuracy ? ` · ±${Math.round(lightbox.meta.photo.accuracy)}m` : ""}
                  </a>
                )}
                <div className="opacity-60">Captured {new Date(lightbox.meta.photo.captured_at).toLocaleString()}</div>
                {lightbox.meta.wos.length > 0 ? (
                  <div className="flex items-center gap-1 flex-wrap mt-1">
                    {lightbox.meta.wos.map((w: any) => (
                      <Badge key={w.id} variant="outline" className="text-white border-white/40">{w.wo_no}{w.contractor ? ` · ${w.contractor}` : ""}</Badge>
                    ))}
                  </div>
                ) : (
                  <div className="opacity-75">No active work order on this date</div>
                )}
              </div>
              <a href={lightbox.src} download target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded">
                <Download className="h-4 w-4" /> Download
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
