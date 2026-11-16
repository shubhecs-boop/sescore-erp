import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { AlertTriangle, ShieldAlert, Megaphone, FileCheck2, ListChecks, CheckCircle2, AlertCircle, ClipboardCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hse-quality")({ component: HSEQualityDashboard });

const SEV_TONE: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-700",
  medium: "bg-amber-500/15 text-amber-700",
  high: "bg-orange-500/15 text-orange-700",
  critical: "bg-red-500/15 text-red-700",
};

function HSEQualityDashboard() {
  const [loading, setLoading] = useState(true);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [ncrs, setNcrs] = useState<any[]>([]);
  const [insps, setInsps] = useState<any[]>([]);
  const [talks, setTalks] = useState<any[]>([]);
  const [permits, setPermits] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
      const since30Date = since30.slice(0, 10);
      const [i, n, ins, tk, pm, pr] = await Promise.all([
        supabase.from("hse_incidents").select("id,severity,status,project_id,occurred_at,description").gte("occurred_at", since30).limit(500),
        supabase.from("qa_ncrs").select("id,severity,status,project_id,raised_at,target_close_date").limit(500),
        supabase.from("qa_inspections").select("id,status,project_id,performed_at").gte("performed_at", since30).limit(500),
        supabase.from("hse_toolbox_talks").select("id,project_id,talk_date,attendee_count").gte("talk_date", since30Date).limit(500),
        supabase.from("hse_permits").select("id,status,valid_to,project_id").limit(500),
        supabase.from("projects").select("id,name").eq("status", "active").order("name").limit(50),
      ]);
      setIncidents(i.data || []); setNcrs(n.data || []); setInsps(ins.data || []);
      setTalks(tk.data || []); setPermits(pm.data || []); setProjects(pr.data || []);
      setLoading(false);
    })();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 86400000).toISOString();

  const k = useMemo(() => {
    const openInc = incidents.filter((i) => i.status !== "closed").length;
    const critInc = incidents.filter((i) => ["high", "critical"].includes(i.severity) && i.status !== "closed").length;
    const openNcr = ncrs.filter((n) => n.status !== "closed").length;
    const overdueNcr = ncrs.filter((n) => n.status !== "closed" && n.target_close_date && n.target_close_date < today).length;
    const inspThisWeek = insps.filter((i) => new Date(i.performed_at) >= new Date(Date.now() - 7 * 86400000)).length;
    const passRate = insps.length ? Math.round((insps.filter((i) => i.status === "pass").length / insps.length) * 100) : 0;
    const activePermits = permits.filter((p) => p.status === "active").length;
    const expiring = permits.filter((p) => p.status === "active" && p.valid_to && p.valid_to < soon).length;
    return { openInc, critInc, openNcr, overdueNcr, inspThisWeek, passRate, activePermits, expiring };
  }, [incidents, ncrs, insps, permits]);

  // Severity heatmap (incidents x severity, last 30d)
  const sevBuckets = useMemo(() => {
    const out: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    incidents.forEach((i) => { out[i.severity] = (out[i.severity] || 0) + 1; });
    return out;
  }, [incidents]);

  // Per-project compliance
  const perProject = useMemo(() => {
    return projects.map((p) => {
      const t = talks.filter((x) => x.project_id === p.id).length;
      const i = insps.filter((x) => x.project_id === p.id).length;
      const ncrOpen = ncrs.filter((x) => x.project_id === p.id && x.status !== "closed").length;
      const inc = incidents.filter((x) => x.project_id === p.id).length;
      // Toolbox compliance: target = 4 talks/month per project
      const compliance = Math.min(100, Math.round((t / 4) * 100));
      return { id: p.id, name: p.name, talks: t, inspections: i, ncrOpen, incidents: inc, compliance };
    }).sort((a, b) => a.compliance - b.compliance);
  }, [projects, talks, insps, ncrs, incidents]);

  if (loading) return <div className="text-muted-foreground">Loading dashboard…</div>;

  return (
    <div className="space-y-4">
      <PageHeader title="HSE & Quality Dashboard" subtitle="30-day rolling KPIs across all projects" />

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        <Tile icon={ShieldAlert} label="Open incidents" value={k.openInc} tone="text-amber-600" />
        <Tile icon={AlertTriangle} label="High/Critical" value={k.critInc} tone="text-red-600" />
        <Tile icon={AlertCircle} label="Open NCRs" value={k.openNcr} tone="text-orange-600" />
        <Tile icon={AlertCircle} label="Overdue NCRs" value={k.overdueNcr} tone="text-red-700" />
        <Tile icon={ListChecks} label="Inspections (7d)" value={k.inspThisWeek} tone="text-blue-600" />
        <Tile icon={CheckCircle2} label="Pass rate (30d)" value={`${k.passRate}%`} tone="text-emerald-600" />
        <Tile icon={FileCheck2} label="Active permits" value={k.activePermits} tone="text-emerald-600" />
        <Tile icon={AlertTriangle} label="Permit < 24h" value={k.expiring} tone="text-orange-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Incident severity (30d)</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-2">
              {(["low", "medium", "high", "critical"] as const).map((sev) => {
                const n = sevBuckets[sev] || 0;
                const max = Math.max(1, ...Object.values(sevBuckets));
                const intensity = Math.max(0.15, n / max);
                return (
                  <div key={sev} className={cn("rounded p-3 text-center", SEV_TONE[sev])}
                    style={{ opacity: 0.4 + intensity * 0.6 }}>
                    <div className="text-2xl font-bold">{n}</div>
                    <div className="text-xs capitalize">{sev}</div>
                  </div>
                );
              })}
            </div>
            {incidents.length === 0 && <div className="text-sm text-muted-foreground mt-2">No incidents in the last 30 days.</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Megaphone className="w-4 h-4" /> Toolbox compliance</CardTitle></CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto">
            {perProject.length === 0 && <div className="text-sm text-muted-foreground">No active projects.</div>}
            {perProject.map((p) => (
              <div key={p.id} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="truncate">{p.name}</span>
                  <span className={cn("font-medium",
                    p.compliance >= 75 ? "text-emerald-600" : p.compliance >= 40 ? "text-amber-600" : "text-red-600")}>
                    {p.compliance}% ({p.talks}/4)
                  </span>
                </div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className={cn("h-full",
                    p.compliance >= 75 ? "bg-emerald-500" : p.compliance >= 40 ? "bg-amber-500" : "bg-red-500")}
                    style={{ width: `${p.compliance}%` }} />
                </div>
              </div>
            ))}
            <div className="text-xs text-muted-foreground pt-1">Target: 4 toolbox talks per project per month.</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><ClipboardCheck className="w-4 h-4" /> Per-project breakdown</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-xs text-muted-foreground">
                  <th className="py-2 pr-4">Project</th>
                  <th className="py-2 pr-4 text-right">Incidents</th>
                  <th className="py-2 pr-4 text-right">Open NCRs</th>
                  <th className="py-2 pr-4 text-right">Inspections</th>
                  <th className="py-2 pr-4 text-right">Toolbox talks</th>
                  <th className="py-2 text-right">Compliance</th>
                </tr>
              </thead>
              <tbody>
                {perProject.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-medium">{p.name}</td>
                    <td className="py-2 pr-4 text-right">{p.incidents}</td>
                    <td className="py-2 pr-4 text-right">
                      {p.ncrOpen > 0 ? <Badge variant="destructive">{p.ncrOpen}</Badge> : <span className="text-muted-foreground">0</span>}
                    </td>
                    <td className="py-2 pr-4 text-right">{p.inspections}</td>
                    <td className="py-2 pr-4 text-right">{p.talks}</td>
                    <td className="py-2 text-right font-medium">{p.compliance}%</td>
                  </tr>
                ))}
                {perProject.length === 0 && (
                  <tr><td colSpan={6} className="py-4 text-center text-muted-foreground">No data.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Tile({ icon: Icon, label, value, tone }: any) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className={cn("text-xs flex items-center gap-1", tone)}><Icon className="w-3 h-3" /> {label}</div>
        <div className={cn("text-2xl font-bold mt-1", tone)}>{value}</div>
      </CardContent>
    </Card>
  );
}
