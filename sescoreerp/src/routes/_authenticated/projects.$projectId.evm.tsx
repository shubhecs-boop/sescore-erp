import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Camera, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/projects/$projectId/evm")({
  component: EvmPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);

function EvmPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [asOf, setAsOf] = useState<string>(new Date().toISOString().slice(0, 10));

  const project = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => (await supabase.from("projects").select("*").eq("id", projectId).maybeSingle()).data,
  });

  const computed = useQuery({
    queryKey: ["evm-compute", projectId, asOf],
    queryFn: async () => {
      const [{ data: budgets }, { data: milestones }, { data: pos }] = await Promise.all([
        supabase.from("project_budgets").select("budget_amount").eq("project_id", projectId),
        supabase.from("project_milestones").select("weightage_pct, completion_pct, target_date").eq("project_id", projectId),
        supabase
          .from("purchase_orders")
          .select("grand_total, po_date")
          .eq("project_id", projectId)
          .lte("po_date", asOf),
      ]);
      const bac = (budgets ?? []).reduce((s, b: any) => s + Number(b.budget_amount || 0), 0);
      const totalWeight = (milestones ?? []).reduce((s, m: any) => s + Number(m.weightage_pct || 0), 0) || 100;
      const pv =
        bac *
        ((milestones ?? [])
          .filter((m: any) => m.target_date && m.target_date <= asOf)
          .reduce((s, m: any) => s + Number(m.weightage_pct || 0), 0) /
          totalWeight);
      const ev =
        bac *
        ((milestones ?? []).reduce(
          (s, m: any) => s + (Number(m.weightage_pct || 0) * Number(m.completion_pct || 0)) / 100,
          0,
        ) /
          totalWeight);
      const ac = (pos ?? []).reduce((s, p: any) => s + Number(p.grand_total || 0), 0);
      return { bac, pv, ev, ac };
    },
  });

  const snapshots = useQuery({
    queryKey: ["evm-snapshots", projectId],
    queryFn: async () =>
      (
        await supabase
          .from("project_evm_snapshots" as never)
          .select("*")
          .eq("project_id", projectId)
          .order("snapshot_date", { ascending: false })
          .limit(20)
      ).data ?? [],
  });

  const snapshot = useMutation({
    mutationFn: async () => {
      if (!computed.data) throw new Error("Nothing to snapshot");
      const { error } = await supabase.from("project_evm_snapshots" as never).insert({
        project_id: projectId,
        snapshot_date: asOf,
        ...computed.data,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Snapshot saved");
      qc.invalidateQueries({ queryKey: ["evm-snapshots", projectId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const c = computed.data;
  const cpi = c && c.ac > 0 ? c.ev / c.ac : null;
  const spi = c && c.pv > 0 ? c.ev / c.pv : null;
  const eac = c && c.ev > 0 ? (c.bac * c.ac) / c.ev : c?.bac ?? 0;
  const vac = c ? c.bac - eac : 0;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/projects/$projectId" params={{ projectId }}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Earned Value — {project.data?.name}</h1>
          <p className="text-sm text-muted-foreground">{project.data?.project_code}</p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-end gap-3">
          <div className="flex-1">
            <Label>As of</Label>
            <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </div>
          <Button onClick={() => snapshot.mutate()} disabled={snapshot.isPending}>
            <Camera className="h-4 w-4 mr-1" /> Snapshot
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Metric label="BAC (Budget)" value={inr(c?.bac ?? 0)} />
            <Metric label="PV (Planned)" value={inr(c?.pv ?? 0)} />
            <Metric label="EV (Earned)" value={inr(c?.ev ?? 0)} />
            <Metric label="AC (Actual)" value={inr(c?.ac ?? 0)} />
            <Metric
              label="CPI (cost)"
              value={cpi ? cpi.toFixed(2) : "—"}
              badge={cpi == null ? undefined : cpi >= 1 ? "good" : "bad"}
            />
            <Metric
              label="SPI (schedule)"
              value={spi ? spi.toFixed(2) : "—"}
              badge={spi == null ? undefined : spi >= 1 ? "good" : "bad"}
            />
            <Metric label="EAC (forecast)" value={inr(eac)} />
            <Metric label="VAC (variance)" value={inr(vac)} badge={vac >= 0 ? "good" : "bad"} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Snapshot history</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground border-b">
                <tr>
                  <th className="py-2">Date</th>
                  <th>BAC</th>
                  <th>PV</th>
                  <th>EV</th>
                  <th>AC</th>
                  <th>CPI</th>
                  <th>SPI</th>
                  <th>EAC</th>
                </tr>
              </thead>
              <tbody>
                {(snapshots.data ?? []).map((s: any) => (
                  <tr key={s.id} className="border-b">
                    <td className="py-2">{format(new Date(s.snapshot_date), "dd MMM yyyy")}</td>
                    <td>{inr(s.bac)}</td>
                    <td>{inr(s.pv)}</td>
                    <td>{inr(s.ev)}</td>
                    <td>{inr(s.ac)}</td>
                    <td>{s.cpi ? Number(s.cpi).toFixed(2) : "—"}</td>
                    <td>{s.spi ? Number(s.spi).toFixed(2) : "—"}</td>
                    <td>{inr(s.eac)}</td>
                  </tr>
                ))}
                {(snapshots.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-muted-foreground">
                      No snapshots yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value, badge }: { label: string; value: string; badge?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold flex items-center gap-2">
        {value}
        {badge === "good" && <TrendingUp className="h-4 w-4 text-green-600" />}
        {badge === "bad" && <TrendingDown className="h-4 w-4 text-red-600" />}
      </div>
    </div>
  );
}
