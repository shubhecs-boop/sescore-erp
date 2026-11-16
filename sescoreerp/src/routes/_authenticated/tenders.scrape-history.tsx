import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { scrapePortal } from "@/lib/tenders.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, History, Loader2, RefreshCw, Eye, RotateCw, ExternalLink, Download, FileText } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export const Route = createFileRoute("/_authenticated/tenders/scrape-history")({
  component: withRoleGate("/tenders/scrape-history", ScrapeHistoryPage),
});

interface Job {
  id: string;
  portal_id: string | null;
  status: string;
  started_at: string;
  finished_at: string | null;
  found_count: number | null;
  new_count: number | null;
  error_message: string | null;
  log: any;
  tender_portals?: { name: string; slug: string } | null;
}

function statusVariant(s: string): "default" | "secondary" | "destructive" | "outline" {
  if (s === "success") return "default";
  if (s === "error") return "destructive";
  if (s === "running") return "secondary";
  return "outline";
}

function ScrapeHistoryPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [portals, setPortals] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [portalFilter, setPortalFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [view, setView] = useState<Job | null>(null);

  const [retryingId, setRetryingId] = useState<string | null>(null);
  const scrapeFn = useServerFn(scrapePortal);

  async function load() {
    setLoading(true);
    let q = supabase
      .from("tender_scrape_jobs")
      .select("*, tender_portals(name, slug)")
      .order("started_at", { ascending: false })
      .limit(200);
    if (portalFilter !== "all") q = q.eq("portal_id", portalFilter);
    if (statusFilter !== "all") q = q.eq("status", statusFilter);
    const [{ data: j }, { data: p }] = await Promise.all([
      q,
      supabase.from("tender_portals").select("id,name").order("name"),
    ]);
    setJobs((j ?? []) as any);
    setPortals((p ?? []) as any);
    setLoading(false);
  }
  useEffect(() => {
    load();
  }, [portalFilter, statusFilter]);

  function duration(j: Job) {
    if (!j.finished_at) return "—";
    const ms = new Date(j.finished_at).getTime() - new Date(j.started_at).getTime();
    return `${(ms / 1000).toFixed(1)}s`;
  }

  async function retry(j: Job) {
    if (!j.portal_id) {
      toast.error("Cannot retry: portal no longer exists");
      return;
    }
    setRetryingId(j.id);
    try {
      const r: any = await scrapeFn({ data: { portal_id: j.portal_id } });
      if (r?.status === "success") {
        toast.success(`Retry succeeded — ${r.new_count ?? 0} new tender(s)`);
      } else {
        toast.error(`Retry failed: ${r?.error_message ?? "Unknown error"}`);
      }
      await load();
    } catch (e: any) {
      toast.error(e?.message ?? "Retry failed");
    } finally {
      setRetryingId(null);
    }
  }

  function durationStr(j: Job) {
    if (!j.finished_at) return "";
    return `${((new Date(j.finished_at).getTime() - new Date(j.started_at).getTime()) / 1000).toFixed(1)}s`;
  }

  function exportCSV() {
    if (!jobs.length) { toast.error("No runs to export"); return; }
    const headers = ["Started", "Finished", "Portal", "Status", "Found", "New", "Duration", "Error"];
    const esc = (v: any) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = jobs.map((j) => [
      new Date(j.started_at).toISOString(),
      j.finished_at ? new Date(j.finished_at).toISOString() : "",
      j.tender_portals?.name ?? "",
      j.status,
      j.found_count ?? 0,
      j.new_count ?? 0,
      durationStr(j),
      j.error_message ?? "",
    ].map(esc).join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scrape-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${jobs.length} run(s) to CSV`);
  }

  function exportPDF() {
    if (!jobs.length) { toast.error("No runs to export"); return; }
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text("Scrape History", 14, 14);
    doc.setFontSize(9);
    doc.text(`Generated ${new Date().toLocaleString()} — ${jobs.length} run(s)`, 14, 20);
    autoTable(doc, {
      startY: 25,
      head: [["Started", "Portal", "Status", "Found", "New", "Duration", "Error"]],
      body: jobs.map((j) => [
        new Date(j.started_at).toLocaleString(),
        j.tender_portals?.name ?? "—",
        j.status,
        String(j.found_count ?? 0),
        String(j.new_count ?? 0),
        durationStr(j) || "—",
        j.error_message ?? "",
      ]),
      styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" },
      headStyles: { fillColor: [30, 41, 59] },
      columnStyles: { 6: { cellWidth: 70 } },
    });
    doc.save(`scrape-history-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success(`Exported ${jobs.length} run(s) to PDF`);
  }

  return (
    <div className="p-6 space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/tenders/portals/setup">
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Portal Setup
        </Link>
      </Button>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <History className="h-7 w-7 text-primary" /> Scrape History
          </h1>
          <p className="text-muted-foreground">All Firecrawl scrape runs across portals.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCSV} disabled={!jobs.length}>
            <Download className="h-4 w-4 mr-1" /> CSV
          </Button>
          <Button variant="outline" onClick={exportPDF} disabled={!jobs.length}>
            <FileText className="h-4 w-4 mr-1" /> PDF
          </Button>
          <Button variant="outline" onClick={load}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Runs ({jobs.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="w-56">
              <Select value={portalFilter} onValueChange={setPortalFilter}>
                <SelectTrigger><SelectValue placeholder="Portal" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All portals</SelectItem>
                  {portals.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-44">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="success">Success</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Portal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Found</TableHead>
                  <TableHead className="text-right">New</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="text-xs whitespace-nowrap">{new Date(j.started_at).toLocaleString()}</TableCell>
                    <TableCell className="font-medium">{j.tender_portals?.name ?? "—"}</TableCell>
                    <TableCell><Badge variant={statusVariant(j.status)}>{j.status}</Badge></TableCell>
                    <TableCell className="text-right">{j.found_count ?? 0}</TableCell>
                    <TableCell className="text-right font-medium">
                      {j.status === "success" && (j.new_count ?? 0) > 0 ? (
                        <Link
                          to="/tenders"
                          search={{ scrape_job: j.id }}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                          title="View tenders created by this run"
                        >
                          {j.new_count} <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span>{j.new_count ?? 0}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{duration(j)}</TableCell>
                    <TableCell className="max-w-[280px] truncate text-xs text-destructive">{j.error_message ?? ""}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {j.status === "error" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => retry(j)}
                            disabled={retryingId === j.id || !j.portal_id}
                            title={!j.portal_id ? "Portal deleted" : "Retry this scrape"}
                          >
                            {retryingId === j.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCw className="h-3 w-3 mr-1" />
                            )}
                            Retry
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setView(j)}>
                          <Eye className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!jobs.length && (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No scrape runs yet. Trigger one from Portal Setup.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Drawer open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DrawerContent size="xl">
          <DrawerHeader>
            <DrawerTitle>
              Run log — {view?.tender_portals?.name} <span className="text-xs font-normal text-muted-foreground">{view && new Date(view.started_at).toLocaleString()}</span>
            </DrawerTitle>
          </DrawerHeader>
          {view && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-4 gap-3">
                <div><div className="text-muted-foreground">Status</div><Badge variant={statusVariant(view.status)}>{view.status}</Badge></div>
                <div><div className="text-muted-foreground">Found</div><div className="font-medium">{view.found_count ?? 0}</div></div>
                <div>
                  <div className="text-muted-foreground">New</div>
                  {view.status === "success" && (view.new_count ?? 0) > 0 ? (
                    <Link to="/tenders" search={{ scrape_job: view.id }} className="font-medium text-primary hover:underline inline-flex items-center gap-1">
                      {view.new_count} <ExternalLink className="h-3 w-3" />
                    </Link>
                  ) : (
                    <div className="font-medium">{view.new_count ?? 0}</div>
                  )}
                </div>
                <div><div className="text-muted-foreground">Duration</div><div>{duration(view)}</div></div>
              </div>
              {view.error_message && (
                <div className="space-y-2">
                  <div className="rounded bg-destructive/10 text-destructive p-2 font-mono whitespace-pre-wrap">{view.error_message}</div>
                  {view.status === "error" && view.portal_id && (
                    <Button
                      size="sm"
                      onClick={async () => { const j = view; setView(null); await retry(j); }}
                      disabled={retryingId === view.id}
                    >
                      {retryingId === view.id ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <RotateCw className="h-3 w-3 mr-1" />}
                      Retry this scrape
                    </Button>
                  )}
                </div>
              )}
              <pre className="rounded border bg-muted/30 p-3 font-mono whitespace-pre-wrap break-words max-h-[50vh] overflow-y-auto">
{Array.isArray((view.log as any)?.lines) ? (view.log as any).lines.join("\n") : JSON.stringify(view.log, null, 2)}
              </pre>
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
