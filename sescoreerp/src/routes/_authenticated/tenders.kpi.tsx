import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/tenders/kpi")({
  component: TenderKpi,
});

function TenderKpi() {
  const [rows, setRows] = useState<any[]>([]);
  const [emd, setEmd] = useState<any[]>([]);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("tenders").select("*");
      setRows(data ?? []);
      const { data: e } = await supabase.from("tender_emd_bg").select("*").eq("status", "active");
      setEmd(e ?? []);
    })();
  }, []);

  const total = rows.length;
  const won = rows.filter((r) => r.status === "won").length;
  const lost = rows.filter((r) => r.status === "lost").length;
  const live = rows.filter((r) => ["identified", "reviewing", "bidding", "submitted"].includes(r.status)).length;
  const pipelineValue = rows.filter((r) => ["bidding", "submitted"].includes(r.status)).reduce((s, r) => s + Number(r.estimated_value ?? 0), 0);
  const wonValue = rows.filter((r) => r.status === "won").reduce((s, r) => s + Number(r.estimated_value ?? 0), 0);
  const winRate = won + lost > 0 ? Math.round((won * 100) / (won + lost)) : 0;
  const avgWinProb = rows.length ? Math.round(rows.reduce((s, r) => s + (r.ai_win_probability ?? 0), 0) / rows.length) : 0;
  const emdLocked = emd.reduce((s, r) => s + Number(r.amount ?? 0), 0);

  // ----- Submission & outcome analytics -----
  const submitted = rows.filter((r) => r.submitted_at);
  const decided = rows.filter((r) => r.status === "won" || r.status === "lost");
  const wonRows = rows.filter((r) => r.status === "won");
  const lostRows = rows.filter((r) => r.status === "lost");
  const submittedValue = submitted.reduce((s, r) => s + Number(r.estimated_value ?? 0), 0);
  const awardedValue = wonRows.reduce((s, r) => s + Number(r.awarded_value ?? r.estimated_value ?? 0), 0);
  const hitRate = submitted.length ? Math.round((wonRows.length * 100) / submitted.length) : 0;
  const avgRank = (() => {
    const ranks = decided.map((r) => Number(r.our_rank)).filter((n) => !isNaN(n) && n > 0);
    return ranks.length ? (ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(2) : "—";
  })();
  const rankBuckets = decided.reduce((acc: Record<string, number>, r) => {
    const k = !r.our_rank ? "Unknown" : r.our_rank === 1 ? "L1 (won)" : r.our_rank === 2 ? "L2" : r.our_rank === 3 ? "L3" : `L${r.our_rank}+`;
    acc[k] = (acc[k] ?? 0) + 1; return acc;
  }, {});
  const reasonBuckets = lostRows.reduce((acc: Record<string, number>, r) => {
    const k = r.lost_reason || "unspecified";
    acc[k] = (acc[k] ?? 0) + 1; return acc;
  }, {});

  const byPortal = Object.entries(
    rows.reduce((acc: any, r) => {
      const k = r.portal || "manual";
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {})
  );

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link></Button>
      <h1 className="text-2xl font-semibold">Tender KPIs</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Total" value={total} />
        <Kpi label="Live" value={live} />
        <Kpi label="Submitted" value={submitted.length} />
        <Kpi label="Won" value={won} />
        <Kpi label="Lost" value={lost} />
        <Kpi label="Win Rate (W/(W+L))" value={`${winRate}%`} />
        <Kpi label="Hit Rate (W/Submitted)" value={`${hitRate}%`} />
        <Kpi label="Avg Rank" value={avgRank} />
        <Kpi label="Avg AI Win Prob" value={`${avgWinProb}%`} />
        <Kpi label="Pipeline Value" value={`₹${pipelineValue.toLocaleString("en-IN")}`} />
        <Kpi label="Submitted Value" value={`₹${submittedValue.toLocaleString("en-IN")}`} />
        <Kpi label="Awarded Value" value={`₹${awardedValue.toLocaleString("en-IN")}`} />
        <Kpi label="Won Value (est.)" value={`₹${wonValue.toLocaleString("en-IN")}`} />
        <Kpi label="EMD/BG Locked" value={`₹${emdLocked.toLocaleString("en-IN")}`} />
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <Card className="p-4">
          <h3 className="font-medium mb-3">Rank distribution (decided bids)</h3>
          {Object.entries(rankBuckets).length === 0 ? (
            <p className="text-sm text-muted-foreground">No outcome data yet.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(rankBuckets).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2">
                  <div className="w-24 text-sm">{k}</div>
                  <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${(Number(v) / decided.length) * 100}%` }} />
                  </div>
                  <div className="w-10 text-right text-sm tabular-nums">{v as number}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-medium mb-3">Top reasons for loss</h3>
          {Object.entries(reasonBuckets).length === 0 ? (
            <p className="text-sm text-muted-foreground">No losses recorded.</p>
          ) : (
            <div className="space-y-2">
              {Object.entries(reasonBuckets).sort((a: any, b: any) => b[1] - a[1]).map(([k, v]) => (
                <div key={k} className="flex items-center gap-2">
                  <div className="w-32 text-sm capitalize">{k.replace(/_/g, " ")}</div>
                  <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                    <div className="h-full bg-rose-500" style={{ width: `${(Number(v) / lostRows.length) * 100}%` }} />
                  </div>
                  <div className="w-10 text-right text-sm tabular-nums">{v as number}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="font-medium mb-3">By Portal</h3>
        <div className="space-y-2">
          {byPortal.length === 0 && <p className="text-sm text-muted-foreground">No data.</p>}
          {byPortal.map(([k, v]: any) => (
            <div key={k} className="flex items-center gap-2">
              <div className="w-32 text-sm">{k}</div>
              <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${(Number(v) / total) * 100}%` }} />
              </div>
              <div className="w-10 text-right text-sm tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: any }) {
  return (
    <Card className="p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </Card>
  );
}
