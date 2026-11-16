import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { scrapePortal } from "@/lib/tenders.functions";
import { unwrapServerResult } from "@/lib/server-fn-result";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Bot, Loader2, RefreshCw, CheckCircle2, XCircle, X, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { PortalCredentialsSheet } from "@/components/tenders/portal-credentials-sheet";
import { useAuth } from "@/hooks/use-auth";

type RunResult = { id: string; name: string; status: "pending" | "running" | "success" | "error"; found?: number; new?: number; error?: string };

export const Route = createFileRoute("/_authenticated/tenders/portals")({
  component: withRoleGate("/tenders/portals", PortalsPage),
});

function PortalsPage() {
  const [portals, setPortals] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [allBusy, setAllBusy] = useState(false);
  const [progress, setProgress] = useState<RunResult[]>([]);
  const [credPortal, setCredPortal] = useState<{ id: string; name: string } | null>(null);
  const { hasRole } = useAuth();
  const canManageCreds = hasRole(["super_admin", "admin", "tender_manager"]);
  const scrape = useServerFn(scrapePortal);

  async function load() {
    const [{ data: p }, { data: j }] = await Promise.all([
      supabase.from("tender_portals").select("*").order("name"),
      supabase.from("tender_scrape_jobs").select("*").order("started_at", { ascending: false }).limit(20),
    ]);
    setPortals(p ?? []); setJobs(j ?? []);
  }
  useEffect(() => { load(); }, []);

  async function toggle(id: string, v: boolean) {
    await supabase.from("tender_portals").update({ is_active: v }).eq("id", id);
    load();
  }

  async function runOne(id: string, name: string) {
    setBusy(id);
    try {
      const r: any = await unwrapServerResult(await scrape({ data: { portal_id: id } }), "status");
      if (r.status === "success") toast.success(`${name}: ${r.new} new of ${r.found} found`);
      else toast.error(`${name}: ${r.error_message ?? r.error ?? "Scrape failed"}`);
      load();
    }
    catch (e: any) { toast.error(`${name}: ${e?.message || "Scrape failed"}`); }
    finally { setBusy(null); }
  }

  async function runAll() {
    const active = portals.filter((p) => p.is_active);
    if (!active.length) { toast.error("No active portals to scrape"); return; }
    setAllBusy(true);
    setProgress(active.map((p) => ({ id: p.id, name: p.name, status: "pending" as const })));
    let totalNew = 0, totalErrors = 0;
    for (const p of active) {
      setProgress((prev) => prev.map((r) => r.id === p.id ? { ...r, status: "running" } : r));
      try {
        const r: any = await unwrapServerResult(await scrape({ data: { portal_id: p.id } }), "status");
        const ok = r.status === "success";
        if (ok) totalNew += Number(r.new ?? 0); else totalErrors++;
        setProgress((prev) => prev.map((x) => x.id === p.id ? {
          ...x, status: ok ? "success" : "error",
          found: r.found ?? 0, new: r.new ?? 0,
          error: ok ? undefined : (r.error_message ?? r.error ?? "Scrape failed"),
        } : x));
      } catch (e: any) {
        totalErrors++;
        setProgress((prev) => prev.map((x) => x.id === p.id ? { ...x, status: "error", error: e?.message || "Scrape failed" } : x));
      }
    }
    setAllBusy(false);
    toast.success(`Done — ${totalNew} new tender(s) across ${active.length} portals${totalErrors ? `, ${totalErrors} failed` : ""}`);
    load();
  }

  const completed = progress.filter((r) => r.status === "success" || r.status === "error").length;
  const pct = progress.length ? Math.round((completed / progress.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link></Button>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2"><Bot className="h-6 w-6 text-primary" />Tender Portals</h1>
          <p className="text-sm text-muted-foreground">Your AI tender bot scans these portals for matching opportunities.</p>
        </div>
        <Button onClick={runAll} disabled={allBusy}>
          {allBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
          Scrape all active
        </Button>
      </div>

      {progress.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-medium text-sm">
                {allBusy ? "Scraping all active portals…" : "Scrape complete"}
              </h3>
              <p className="text-xs text-muted-foreground">{completed} of {progress.length} portals processed</p>
            </div>
            {!allBusy && (
              <Button size="sm" variant="ghost" onClick={() => setProgress([])}>
                <X className="h-3.5 w-3.5 mr-1" /> Dismiss
              </Button>
            )}
          </div>
          <Progress value={pct} />
          <div className="space-y-1.5 text-xs max-h-64 overflow-y-auto">
            {progress.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 border-b last:border-0 pb-1">
                <span className="flex items-center gap-2 min-w-0">
                  {r.status === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />}
                  {r.status === "success" && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                  {r.status === "error" && <XCircle className="h-3.5 w-3.5 text-destructive shrink-0" />}
                  {r.status === "pending" && <span className="h-3.5 w-3.5 rounded-full border border-muted-foreground/30 shrink-0" />}
                  <span className="truncate font-medium">{r.name}</span>
                </span>
                <span className="text-muted-foreground shrink-0">
                  {r.status === "success" && `${r.new ?? 0} new / ${r.found ?? 0} found`}
                  {r.status === "error" && <span className="text-destructive truncate max-w-[260px] sm:max-w-[420px] inline-block align-bottom" title={r.error}>{r.error}</span>}
                  {r.status === "running" && "Scraping…"}
                  {r.status === "pending" && "Queued"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4 bg-amber-50 border-amber-200 text-sm">
        <p className="font-medium text-amber-900">Heads-up on portals with mandatory login (GeM, IREPS):</p>
        <p className="text-amber-800 mt-1">Firecrawl scrapes public pages. For portals requiring login + DSC, the bot tracks listings only. Bid submission stays manual (DSC is legally required).</p>
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        {portals.map((p) => (
          <Card key={p.id} className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">{p.name}</div>
                <a className="text-xs text-primary hover:underline" href={p.base_url} target="_blank" rel="noreferrer">{p.base_url}</a>
              </div>
              <Switch checked={p.is_active} onCheckedChange={(v) => toggle(p.id, v)} />
            </div>
            <div className="flex flex-wrap gap-1">
              {(p.keywords ?? []).map((k: string) => <Badge key={k} variant="secondary" className="text-xs">{k}</Badge>)}
            </div>
            {p.notes && <p className="text-xs text-muted-foreground">{p.notes}</p>}
            <div className="flex items-center justify-between pt-2 border-t gap-2">
              <div className="text-xs text-muted-foreground flex-1 min-w-0 truncate">
                {p.last_scraped_at ? `Last: ${format(new Date(p.last_scraped_at), "dd MMM HH:mm")} (${p.last_scrape_status})` : "Never scraped"}
              </div>
              <div className="flex gap-1.5 shrink-0">
                {canManageCreds && p.login_required && (
                  <Button size="sm" variant="ghost" onClick={() => setCredPortal({ id: p.id, name: p.name })} title="Manage credentials">
                    <KeyRound className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button size="sm" variant="outline" disabled={busy === p.id || !p.is_active} onClick={() => runOne(p.id, p.name)}>
                  {busy === p.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Bot className="h-3.5 w-3.5 mr-1" />}
                  Scrape now
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <h3 className="font-medium mb-3">Recent scrape jobs</h3>
        {jobs.length === 0 ? <p className="text-sm text-muted-foreground">No jobs yet.</p> : (
          <div className="space-y-1.5 text-sm">
            {jobs.map((j) => {
              const portal = portals.find((p) => p.id === j.portal_id);
              return (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-b pb-1.5 last:border-0">
                  <span>{portal?.name ?? "—"}</span>
                  <span className="text-muted-foreground">{format(new Date(j.started_at), "dd MMM HH:mm")}</span>
                  <Badge variant={j.status === "success" ? "default" : j.status === "error" ? "destructive" : "secondary"}>{j.status}</Badge>
                  <span>{j.new_count}/{j.found_count}</span>
                  {j.error_message && <span className="text-rose-600 truncate max-w-[300px]">{j.error_message}</span>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <PortalCredentialsSheet
        portalId={credPortal?.id ?? null}
        portalName={credPortal?.name ?? ""}
        onClose={() => setCredPortal(null)}
      />
    </div>
  );
}
