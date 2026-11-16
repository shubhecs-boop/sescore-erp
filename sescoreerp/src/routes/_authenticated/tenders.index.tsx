import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { aiDailyBrief } from "@/lib/tenders.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Plus, Settings2, CalendarDays, RefreshCw, Search, History, X } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/tenders/")({
  validateSearch: (s: Record<string, unknown>): { scrape_job?: string } => (
    typeof s.scrape_job === "string" ? { scrape_job: s.scrape_job } : {}
  ),

  component: TendersList,
});

type T = any;

const GUJARAT = "Gujarat";
const NEIGHBOURS = ["Maharashtra", "Rajasthan", "Madhya Pradesh", "Daman and Diu", "Dadra and Nagar Haveli"];
const STATE_OPTIONS = [
  "All states", GUJARAT, ...NEIGHBOURS,
  "Karnataka", "Tamil Nadu", "Telangana", "Andhra Pradesh", "Kerala",
  "Delhi", "Uttar Pradesh", "Haryana", "Punjab", "West Bengal", "Odisha",
  "Bihar", "Jharkhand", "Chhattisgarh", "Uttarakhand", "Himachal Pradesh",
  "Goa", "Assam", "All India / Central",
];

function statePriority(s: string | null | undefined): number {
  if (!s) return 4;
  if (s === GUJARAT) return 1;
  if (NEIGHBOURS.includes(s)) return 2;
  if (/central|all india|india/i.test(s)) return 4;
  return 3;
}

function TendersList() {
  const nav = useNavigate();
  const { scrape_job } = Route.useSearch();
  const [tenders, setTenders] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [stateFilter, setStateFilter] = useState<string>(GUJARAT);
  const [brief, setBrief] = useState<string>("");
  const [briefLoading, setBriefLoading] = useState(false);
  const aiBrief = useServerFn(aiDailyBrief);

  async function load() {
    setLoading(true);
    setLoadError(null);
    let query = supabase.from("tenders").select("*")
      .order("scraped_at", { ascending: false, nullsFirst: false })
      .order("publish_date", { ascending: false, nullsFirst: false })
      .limit(300);
    if (scrape_job) query = query.eq("scrape_job_id", scrape_job);
    const { data, error } = await query;
    if (error) setLoadError(error.message);
    setTenders(data ?? []);
    setLoading(false);
  }
  useEffect(() => { load(); }, [scrape_job]);

  async function refreshBrief() {
    setBriefLoading(true);
    try {
      const r = await aiBrief();
      setBrief(r.brief);
    } catch (e: any) { setBrief(`AI brief unavailable: ${e.message}`); }
    finally { setBriefLoading(false); }
  }

  const filtered = tenders
    .filter((t) => {
      if (status !== "all" && t.status !== status) return false;
      if (stateFilter === GUJARAT) {
        // Gujarat view = Gujarat + neighbouring states
        const sp = statePriority(t.state);
        if (sp > 2) return false;
      } else if (stateFilter !== "All states") {
        if ((t.state ?? "") !== stateFilter) return false;
      }
      if (q && !`${t.title} ${t.tender_no_external ?? ""} ${t.portal ?? ""} ${t.state ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    })
    // Gujarat-first within results, latest first as secondary sort
    .sort((a, b) => {
      const pa = statePriority(a.state), pb = statePriority(b.state);
      if (pa !== pb) return pa - pb;
      const da = new Date(a.scraped_at ?? a.publish_date ?? 0).getTime();
      const db = new Date(b.scraped_at ?? b.publish_date ?? 0).getTime();
      return db - da;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Tenders</h1>
          <p className="text-sm text-muted-foreground">AI-driven bid command center — Gujarat &amp; nearby states prioritised, latest first.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild><Link to="/tenders/calendar"><CalendarDays className="h-4 w-4 mr-1" />Calendar</Link></Button>
          <Button variant="outline" size="sm" asChild><Link to="/tenders/portals"><Settings2 className="h-4 w-4 mr-1" />Portals</Link></Button>
          <Button size="sm" asChild><Link to="/tenders/new"><Plus className="h-4 w-4 mr-1" />New Tender</Link></Button>
        </div>
      </div>

      {/* AI brief */}
      <Card className="p-4 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2"><Sparkles className="h-5 w-5 text-primary" /></div>
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <div className="font-medium">AI Daily Brief</div>
              <Button size="sm" variant="ghost" onClick={refreshBrief} disabled={briefLoading}>
                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${briefLoading ? "animate-spin" : ""}`} />Generate
              </Button>
            </div>
            <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
              {brief || "Click Generate to get an executive summary of your live tender pipeline."}
            </p>
          </div>
        </div>
      </Card>

      {scrape_job && (
        <Card className="p-3 flex items-center justify-between gap-2 bg-primary/5 border-primary/30">
          <div className="flex items-center gap-2 text-sm">
            <History className="h-4 w-4 text-primary" />
            Showing tenders created by scrape run
            <code className="font-mono text-xs bg-background px-1.5 py-0.5 rounded">{scrape_job.slice(0, 8)}</code>
            <Badge variant="secondary">{filtered.length}</Badge>
          </div>
          <Button size="sm" variant="ghost" onClick={() => nav({ to: "/tenders", search: {} })}>
            <X className="h-3.5 w-3.5 mr-1" /> Clear filter
          </Button>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search title, tender no, portal, state..." className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
          {STATE_OPTIONS.map((s) => (
            <option key={s} value={s}>{s === GUJARAT ? "Gujarat + nearby (default)" : s}</option>
          ))}
        </select>
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All status</option>
          <option value="identified">Identified</option>
          <option value="reviewing">Reviewing</option>
          <option value="bidding">Bidding</option>
          <option value="submitted">Submitted</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
          <option value="dropped">Dropped</option>
        </select>
      </div>

      {/* List */}
      <div className="space-y-2">
        {loading && (
          <>
            {[0, 1, 2, 3].map((i) => (
              <Card key={i} className="p-4">
                <div className="animate-pulse space-y-2">
                  <div className="h-4 w-2/3 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                  <div className="h-3 w-1/3 rounded bg-muted" />
                </div>
              </Card>
            ))}
          </>
        )}
        {!loading && loadError && (
          <Card className="p-6 text-center space-y-3">
            <div className="text-sm text-destructive">Could not load tenders: {loadError}</div>
            <Button size="sm" variant="outline" onClick={load}><RefreshCw className="h-3.5 w-3.5 mr-1" />Retry</Button>
          </Card>
        )}
        {!loading && !loadError && filtered.length === 0 && <Card className="p-10 text-center text-muted-foreground">No tenders yet. Add one manually, paste a URL, or run the scraper.</Card>}
        {!loading && filtered.map((t) => (
          <Card key={t.id} className="p-4 hover:border-primary/40 cursor-pointer transition" onClick={() => nav({ to: "/tenders/$tenderId", params: { tenderId: t.id } })}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap gap-2 items-center">
                  <h3 className="font-medium truncate">{t.title}</h3>
                  {t.state && (
                    <Badge variant="outline" className={statePriority(t.state) === 1 ? "border-emerald-500/50 text-emerald-700 dark:text-emerald-400" : statePriority(t.state) === 2 ? "border-sky-500/50 text-sky-700 dark:text-sky-400" : ""}>
                      {t.state}
                    </Badge>
                  )}
                  {t.portal && <Badge variant="outline">{t.portal}</Badge>}
                  <Badge>{t.status}</Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-3">
                  {t.tender_no_external && <span>#{t.tender_no_external}</span>}
                  {t.estimated_value != null && <span>₹{Number(t.estimated_value).toLocaleString("en-IN")}</span>}
                  {t.publish_date && <span>Published {format(new Date(t.publish_date), "dd MMM")}</span>}
                  {t.submission_deadline && <span>Closes {format(new Date(t.submission_deadline), "dd MMM yyyy")}</span>}
                  {t.location && <span>{t.location}</span>}
                </div>
                {t.ai_summary && <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{t.ai_summary}</p>}
              </div>
              <div className="text-right shrink-0">
                {t.ai_win_probability != null && (
                  <div>
                    <div className="text-xs text-muted-foreground">Win prob</div>
                    <div className={`text-lg font-semibold ${t.ai_win_probability >= 70 ? "text-emerald-600" : t.ai_win_probability >= 40 ? "text-amber-600" : "text-rose-600"}`}>{t.ai_win_probability}%</div>
                  </div>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
