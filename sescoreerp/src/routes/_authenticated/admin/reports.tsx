import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Loader2, Download, Play, Calendar } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/role-gate";
import { runReport, createReportSchedule, listReportRuns } from "@/lib/reports.functions";
import { ReportBuilderDialog, EditReportButton, type ReportDef } from "@/components/reports/report-builder-dialog";



export const Route = createFileRoute("/_authenticated/admin/reports")({
  component: () => (
    <RoleGate route="/admin/reports">
      <ReportsAdminPage />
    </RoleGate>
  ),
});

function ReportsAdminPage() {
  const qc = useQueryClient();
  const run = useServerFn(runReport);
  const sched = useServerFn(createReportSchedule);
  const fetchRuns = useServerFn(listReportRuns);

  const defs = useQuery({
    queryKey: ["report_defs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_definitions" as never)
        .select("id, code, name, description, source, columns, default_filters, default_format, allowed_roles, active")
        .order("name");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });


  const runs = useQuery({
    queryKey: ["report_runs"],
    queryFn: async () => (await fetchRuns({ data: { limit: 30 } })).items as any[],
  });

  const schedules = useQuery({
    queryKey: ["report_schedules"],
    queryFn: async () => {
      const { data } = await supabase
        .from("report_schedules" as never)
        .select("id, name, cron, format, active, next_run_at, definition:report_definitions(name,code)")
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []) as any[];
    },
  });

  const runMutation = useMutation({
    mutationFn: async (vars: { definitionId: string; format: "xlsx" | "csv" }) =>
      run({ data: { definitionId: vars.definitionId, format: vars.format } }),
    onSuccess: (res) => {
      toast.success(`Report ready (${res.rows} rows)`);
      window.open(res.url, "_blank");
      qc.invalidateQueries({ queryKey: ["report_runs"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-muted-foreground">Build, run, schedule, and download enterprise reports.</p>
        </div>
        <ReportBuilderDialog onSaved={() => qc.invalidateQueries({ queryKey: ["report_defs"] })} />
      </div>

      <Card>
        <CardHeader><CardTitle>Available reports</CardTitle></CardHeader>

        <CardContent>
          {defs.isLoading ? <Loader2 className="animate-spin" /> : null}
          <div className="grid md:grid-cols-2 gap-3">
            {(defs.data ?? []).map((d) => (
              <div key={d.id} className={`border rounded-lg p-3 flex flex-col gap-2 ${d.active === false ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold flex items-center gap-2">
                      {d.name}
                      {d.active === false ? <Badge variant="secondary">inactive</Badge> : null}
                    </div>
                    <div className="text-xs text-muted-foreground">{d.description}</div>
                    <div className="text-xs mt-1 font-mono text-muted-foreground">{d.code} · {d.source}</div>
                  </div>
                  <Badge variant="outline">{d.default_format?.toUpperCase()}</Badge>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button
                    size="sm"
                    onClick={() => runMutation.mutate({ definitionId: d.id, format: "xlsx" })}
                    disabled={runMutation.isPending || d.active === false}
                  >
                    <Play className="h-4 w-4 mr-1" /> Run XLSX
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => runMutation.mutate({ definitionId: d.id, format: "csv" })}
                    disabled={runMutation.isPending || d.active === false}
                  >
                    Run CSV
                  </Button>
                  <ScheduleButton definitionId={d.id} defaultName={d.name} onCreate={sched} onDone={() => qc.invalidateQueries({ queryKey: ["report_schedules"] })} />
                  <EditReportButton
                    def={{
                      id: d.id,
                      code: d.code,
                      name: d.name,
                      description: d.description ?? "",
                      source: d.source,
                      columns: (d.columns as ReportDef["columns"]) ?? [],
                      default_filters: (d.default_filters as Record<string, unknown>) ?? {},
                      default_format: (d.default_format ?? "xlsx") as "xlsx" | "csv",
                      allowed_roles: (d.allowed_roles as string[]) ?? [],
                      active: d.active !== false,
                    }}
                    onSaved={() => qc.invalidateQueries({ queryKey: ["report_defs"] })}
                  />
                </div>
              </div>

            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>Recent runs</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              {(runs.data ?? []).map((r) => (
                <div key={r.id} className="flex items-center justify-between border-b pb-2">
                  <div>
                    <div className="font-mono text-xs text-muted-foreground">{r.id.slice(0, 8)}</div>
                    <div className="text-xs">{new Date(r.created_at).toLocaleString()}</div>
                    <Badge variant={r.status === "success" ? "default" : r.status === "failed" ? "destructive" : "secondary"}>
                      {r.status}
                    </Badge>{" "}
                    <span className="text-xs text-muted-foreground">{r.row_count ?? 0} rows · {r.format}</span>
                  </div>
                  {r.artifact_url ? (
                    <a href={r.artifact_url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline"><Download className="h-4 w-4" /></Button>
                    </a>
                  ) : null}
                </div>
              ))}
              {(runs.data ?? []).length === 0 ? <p className="text-muted-foreground">No runs yet.</p> : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Schedules</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              {(schedules.data ?? []).map((s) => (
                <div key={s.id} className="flex items-center justify-between border-b pb-2">
                  <div>
                    <div className="font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.definition?.name} · cron <code>{s.cron}</code></div>
                    <div className="text-xs">Next: {s.next_run_at ? new Date(s.next_run_at).toLocaleString() : "—"}</div>
                  </div>
                  <Badge variant={s.active ? "default" : "secondary"}>{s.active ? "active" : "paused"}</Badge>
                </div>
              ))}
              {(schedules.data ?? []).length === 0 ? <p className="text-muted-foreground">No schedules.</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ScheduleButton({
  definitionId,
  defaultName,
  onCreate,
  onDone,
}: {
  definitionId: string;
  defaultName: string;
  onCreate: ReturnType<typeof useServerFn<typeof createReportSchedule>>;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [cron, setCron] = useState("0 6 * * 1");
  const [format, setFormat] = useState<"xlsx" | "csv">("xlsx");
  const [busy, setBusy] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost"><Calendar className="h-4 w-4 mr-1" /> Schedule</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Schedule report</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Cron</Label><Input value={cron} onChange={(e) => setCron(e.target.value)} placeholder="0 6 * * 1" /></div>
          <div>
            <Label>Format</Label>
            <Select value={format} onValueChange={(v) => setFormat(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="xlsx">Excel</SelectItem>
                <SelectItem value="csv">CSV</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onCreate({ data: { definitionId, name, cron, format } });
                toast.success("Schedule created");
                setOpen(false);
                onDone();
              } catch (e: any) {
                toast.error(e?.message ?? "Failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
