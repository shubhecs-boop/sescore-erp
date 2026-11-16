import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  listAnalyticsAlerts,
  setAnalyticsAlertStatus,
  refreshAnalyticsNow,
  getAnalyticsKpiSnapshot,
} from "@/lib/analytics.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/_authenticated/analytics/anomalies")({ component: AnomaliesPage });

const SEV: Record<string, string> = {
  critical: "bg-destructive text-destructive-foreground",
  high: "bg-orange-500 text-white",
  medium: "bg-yellow-500 text-black",
  low: "bg-muted text-foreground",
};

const KIND_LABEL: Record<string, string> = {
  ar_aging: "AR Aging",
  ap_aging: "AP Aging",
  po_grn_variance: "PO/GRN Variance",
  fuel_deviation: "Fuel Deviation",
  attendance_drop: "Attendance Drop",
};

function AnomaliesPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<"open" | "acknowledged" | "resolved" | "all">("open");
  const [kind, setKind] = useState<string>("all");

  const list = useServerFn(listAnalyticsAlerts);
  const kpi = useServerFn(getAnalyticsKpiSnapshot);
  const setStat = useServerFn(setAnalyticsAlertStatus);
  const refresh = useServerFn(refreshAnalyticsNow);

  const alertsQ = useQuery({
    queryKey: ["analytics-alerts", status, kind],
    queryFn: () => list({ data: { status, kind: kind === "all" ? undefined : kind, limit: 200 } }),
  });
  const kpiQ = useQuery({ queryKey: ["analytics-kpi"], queryFn: () => kpi() });

  const refreshM = useMutation({
    mutationFn: () => refresh(),
    onSuccess: (r: any) => {
      toast.success(`Refreshed views; ${r?.detected ?? 0} new anomalies`);
      qc.invalidateQueries({ queryKey: ["analytics-alerts"] });
      qc.invalidateQueries({ queryKey: ["analytics-kpi"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Refresh failed"),
  });

  const updateM = useMutation({
    mutationFn: (vars: { id: string; status: "acknowledged" | "resolved" }) =>
      setStat({ data: vars }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analytics-alerts"] }),
    onError: (e: any) => toast.error(e?.message ?? "Update failed"),
  });

  const k = kpiQ.data?.kpi as any;
  const fmt = (n: any) =>
    n == null ? "—" : `₹${Math.round(Number(n)).toLocaleString("en-IN")}`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard label="AR outstanding" value={fmt(k?.ar_outstanding)} loading={kpiQ.isLoading} />
        <KpiCard label="AP outstanding" value={fmt(k?.ap_outstanding)} loading={kpiQ.isLoading} />
        <KpiCard label="Sales 30d" value={fmt(k?.sales_30d)} loading={kpiQ.isLoading} />
        <KpiCard label="POs 30d" value={fmt(k?.po_30d)} loading={kpiQ.isLoading} />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Anomaly Alerts
          </CardTitle>
          <div className="flex items-center gap-2">
            <Select value={status} onValueChange={(v) => setStatus(v as any)}>
              <SelectTrigger className="h-8 w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="acknowledged">Acknowledged</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger className="h-8 w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All kinds</SelectItem>
                {Object.entries(KIND_LABEL).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={() => refreshM.mutate()} disabled={refreshM.isPending}>
              {refreshM.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
              Refresh & Detect
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {alertsQ.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : (alertsQ.data?.rows?.length ?? 0) === 0 ? (
            <div className="text-sm text-muted-foreground text-center py-8 flex flex-col items-center gap-2">
              <CheckCircle2 className="h-8 w-8 text-green-500" />
              No alerts in this view.
            </div>
          ) : (
            <div className="divide-y">
              {alertsQ.data!.rows.map((a: any) => (
                <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className={SEV[a.severity] ?? SEV.medium}>{a.severity}</Badge>
                      <Badge variant="outline">{KIND_LABEL[a.kind] ?? a.kind}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(a.created_at), "dd MMM yy HH:mm")}
                      </span>
                      {a.status !== "open" && <Badge variant="secondary">{a.status}</Badge>}
                    </div>
                    <p className="text-sm">{a.message}</p>
                    {a.z_score != null && (
                      <p className="text-xs text-muted-foreground">
                        z={Number(a.z_score).toFixed(2)} · mean={Number(a.baseline_mean ?? 0).toFixed(2)} · sd={Number(a.baseline_stddev ?? 0).toFixed(2)}
                      </p>
                    )}
                  </div>
                  {a.status !== "resolved" && (
                    <div className="flex gap-1 shrink-0">
                      {a.status === "open" && (
                        <Button size="sm" variant="ghost" onClick={() => updateM.mutate({ id: a.id, status: "acknowledged" })}>
                          Ack
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => updateM.mutate({ id: a.id, status: "resolved" })}>
                        Resolve
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({ label, value, loading }: { label: string; value: string; loading: boolean }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        {loading ? <Skeleton className="h-6 w-24 mt-1" /> : <p className="text-lg font-semibold mt-1">{value}</p>}
      </CardContent>
    </Card>
  );
}
