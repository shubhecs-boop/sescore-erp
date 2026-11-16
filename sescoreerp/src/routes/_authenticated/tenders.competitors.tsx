import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Trophy, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/tenders/competitors")({
  component: CompetitorIntel,
});

function CompetitorIntel() {
  const [comps, setComps] = useState<any[]>([]);
  const [tenders, setTenders] = useState<any[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    (async () => {
      const [{ data: c }, { data: t }] = await Promise.all([
        supabase.from("tender_competitors").select("*"),
        supabase.from("tenders").select("id,title,status,estimated_value,awarded_value,l1_bidder,submitted_at,portal"),
      ]);
      setComps(c ?? []);
      setTenders(t ?? []);
    })();
  }, []);

  const tendersById = useMemo(() => Object.fromEntries(tenders.map((t) => [t.id, t])), [tenders]);

  // Aggregate per competitor name
  const stats = useMemo(() => {
    const map = new Map<string, any>();
    for (const c of comps) {
      const t = tendersById[c.tender_id];
      if (!t) continue;
      const key = c.competitor_name.trim();
      if (!map.has(key)) {
        map.set(key, {
          name: key,
          encounters: 0,
          weWon: 0,
          theyWon: 0,
          decided: 0,
          priceSamples: [] as number[],
          deltaSamples: [] as number[],
          tenders: [] as any[],
        });
      }
      const s = map.get(key);
      s.encounters += 1;
      s.tenders.push({ ...t, comp: c });
      if (t.status === "won" || t.status === "lost") {
        s.decided += 1;
        if (t.status === "won") s.weWon += 1;
        // they won if status==lost AND (l1_bidder matches name OR competitor is_winner)
        if (t.status === "lost" && (c.is_winner || (t.l1_bidder && t.l1_bidder.toLowerCase().includes(key.toLowerCase())))) {
          s.theyWon += 1;
        }
      }
      if (c.bid_price) {
        s.priceSamples.push(Number(c.bid_price));
        const ours = Number(t.estimated_value ?? 0);
        if (ours > 0) s.deltaSamples.push(((Number(c.bid_price) - ours) / ours) * 100);
      }
    }
    return Array.from(map.values()).map((s) => ({
      ...s,
      winRate: s.decided > 0 ? Math.round((s.weWon * 100) / s.decided) : null,
      avgBid: s.priceSamples.length ? s.priceSamples.reduce((a: number, b: number) => a + b, 0) / s.priceSamples.length : null,
      avgDelta: s.deltaSamples.length ? s.deltaSamples.reduce((a: number, b: number) => a + b, 0) / s.deltaSamples.length : null,
    })).sort((a, b) => b.encounters - a.encounters);
  }, [comps, tendersById]);

  const filtered = stats.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()));

  const totals = {
    competitors: stats.length,
    encounters: comps.length,
    avgWinVsField: stats.length
      ? Math.round(stats.filter((s) => s.winRate != null).reduce((a, b) => a + (b.winRate ?? 0), 0) / Math.max(1, stats.filter((s) => s.winRate != null).length))
      : 0,
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back to Tenders</Link></Button>
      <div>
        <h1 className="text-2xl font-semibold">Competitor Intelligence</h1>
        <p className="text-sm text-muted-foreground">Win-rate vs each competitor across all tendered opportunities.</p>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <Stat label="Tracked competitors" value={totals.competitors} />
        <Stat label="Total encounters" value={totals.encounters} />
        <Stat label="Avg win-rate vs field" value={`${totals.avgWinVsField}%`} />
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input placeholder="Filter competitor…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">No competitor data yet. Log competitors from a tender's Competitors tab.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b">
                <tr>
                  <th className="text-left py-2 px-2">Competitor</th>
                  <th className="text-right px-2">Encounters</th>
                  <th className="text-right px-2">Decided</th>
                  <th className="text-right px-2">We Won</th>
                  <th className="text-right px-2">They Won</th>
                  <th className="text-right px-2">Win-Rate</th>
                  <th className="text-right px-2">Avg Bid</th>
                  <th className="text-right px-2">Avg Δ vs Us</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.name} className="border-b last:border-b-0 align-top">
                    <td className="py-2 px-2 font-medium">
                      {s.name}
                      <details className="mt-1">
                        <summary className="text-xs text-muted-foreground cursor-pointer">View {s.tenders.length} tender(s)</summary>
                        <ul className="text-xs mt-1 space-y-0.5">
                          {s.tenders.map((t: any) => (
                            <li key={t.id}>
                              <Link to="/tenders/$tenderId" params={{ tenderId: t.id }} className="hover:underline">
                                {t.title}
                              </Link>{" "}
                              <Badge variant="outline" className="ml-1 text-[10px]">{t.status}</Badge>
                              {t.comp.is_winner && <Trophy className="inline h-3 w-3 text-amber-500 ml-1" />}
                            </li>
                          ))}
                        </ul>
                      </details>
                    </td>
                    <td className="text-right px-2">{s.encounters}</td>
                    <td className="text-right px-2">{s.decided}</td>
                    <td className="text-right px-2 text-emerald-600">{s.weWon}</td>
                    <td className="text-right px-2 text-rose-600">{s.theyWon}</td>
                    <td className="text-right px-2 font-semibold">
                      {s.winRate == null ? "—" : (
                        <span className={s.winRate >= 60 ? "text-emerald-600" : s.winRate >= 30 ? "text-amber-600" : "text-rose-600"}>
                          {s.winRate}%
                        </span>
                      )}
                    </td>
                    <td className="text-right px-2">{s.avgBid ? `₹${Math.round(s.avgBid).toLocaleString("en-IN")}` : "—"}</td>
                    <td className={`text-right px-2 ${s.avgDelta == null ? "" : s.avgDelta > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {s.avgDelta == null ? "—" : `${s.avgDelta > 0 ? "+" : ""}${s.avgDelta.toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: any }) {
  return (
    <Card className="p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </Card>
  );
}
