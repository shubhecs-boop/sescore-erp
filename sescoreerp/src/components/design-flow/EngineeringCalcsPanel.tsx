import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { transitionDesignStage } from "@/lib/design-flow.functions";
import { FIRE_SUBSYSTEMS } from "@/lib/design-flow-spec";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocumentList } from "@/components/document-list";
import { CheckCircle2, Calculator, Save } from "lucide-react";
import { toast } from "sonner";

export function EngineeringCalcsPanel({
  flowId,
  calcs,
  stages,
  onReload,
}: {
  flowId: string;
  calcs: any[];
  stages: any[];
  onReload: () => void;
}) {
  const transitionFn = useServerFn(transitionDesignStage);
  const [rows, setRows] = useState<any[]>([]);
  const [activeSub, setActiveSub] = useState<string>("hydrant");

  const stageC = stages.find((s) => s.stage_code === "C");
  const stageD = stages.find((s) => s.stage_code === "D");

  useEffect(() => {
    setRows(calcs.map((c) => ({ ...c })));
    if (calcs.length && !calcs.some((c) => c.subsystem === activeSub)) {
      setActiveSub(calcs[0].subsystem);
    }
  }, [calcs]);

  const current = rows.find((r) => r.subsystem === activeSub);

  function patchRow(subsystem: string, patch: Record<string, any>) {
    setRows((prev) => prev.map((r) => (r.subsystem === subsystem ? { ...r, ...patch } : r)));
  }

  const saveRow = useMutation({
    mutationFn: async (row: any) => {
      const db = supabase as any;
      const { error } = await db
        .from("design_engineering_calcs")
        .update({
          is_applicable: !!row.is_applicable,
          prelim_scope: row.prelim_scope || null,
          prelim_status: row.prelim_status || "pending",
          design_standard: row.design_standard || null,
          flow_lpm: row.flow_lpm === "" || row.flow_lpm == null ? null : Number(row.flow_lpm),
          pump_head_m: row.pump_head_m === "" || row.pump_head_m == null ? null : Number(row.pump_head_m),
          residual_pressure_bar: row.residual_pressure_bar === "" || row.residual_pressure_bar == null ? null : Number(row.residual_pressure_bar),
          tank_capacity_kl: row.tank_capacity_kl === "" || row.tank_capacity_kl == null ? null : Number(row.tank_capacity_kl),
          main_pump_spec: row.main_pump_spec || null,
          jockey_pump_spec: row.jockey_pump_spec || null,
          diesel_standby_spec: row.diesel_standby_spec || null,
          pipe_sizing_summary: row.pipe_sizing_summary || null,
          equipment_sizing_notes: row.equipment_sizing_notes || null,
          calc_sheet_paths: row.calc_sheet_paths ?? [],
        })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Engineering data saved");
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save"),
  });

  const markStage = useMutation({
    mutationFn: async ({ code, status }: { code: "C" | "D"; status: "in_progress" | "completed" }) => {
      await transitionFn({ data: { flowId, stageCode: code, status } });
    },
    onSuccess: (_d, vars) => {
      toast.success(`Stage ${vars.code} marked ${vars.status}`);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const subLabel = (key: string) =>
    FIRE_SUBSYSTEMS.find((s) => s.key === key)?.label ?? key;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">C) Preliminary: {stageC?.status ?? "pending"}</Badge>
          <Badge variant="outline">D) Detailed Calcs: {stageD?.status ?? "pending"}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => markStage.mutate({ code: "C", status: "completed" })}>
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete Stage C (Preliminary)
          </Button>
          <Button size="sm" onClick={() => markStage.mutate({ code: "D", status: "completed" })}>
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete Stage D (Detailed Calcs)
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">C) Fire Protection Subsystems</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {rows.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveSub(r.subsystem)}
                className={`w-full text-left rounded-md border p-2.5 text-xs transition-colors cursor-pointer ${
                  r.subsystem === activeSub ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{subLabel(r.subsystem)}</span>
                  <Badge variant={r.is_applicable ? "outline" : "secondary"} className="text-[10px]">
                    {r.is_applicable ? r.prelim_status : "N/A"}
                  </Badge>
                </div>
                <div className="text-muted-foreground mt-1 flex flex-wrap gap-x-2">
                  {r.flow_lpm != null && <span>{r.flow_lpm} LPM</span>}
                  {r.pump_head_m != null && <span>{r.pump_head_m} m head</span>}
                  {r.tank_capacity_kl != null && <span>{r.tank_capacity_kl} KL tank</span>}
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        {current && (
          <Card className="lg:col-span-8">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Calculator className="h-4 w-4 text-primary" />
                {subLabel(current.subsystem)}
              </CardTitle>
              <label className="flex items-center gap-2 text-xs">
                <span>Applicable</span>
                <Switch
                  checked={!!current.is_applicable}
                  onCheckedChange={(v) => patchRow(current.subsystem, { is_applicable: v })}
                />
              </label>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label>Preliminary Design Status (Stage C)</Label>
                  <Select
                    value={current.prelim_status ?? "pending"}
                    onValueChange={(v) => patchRow(current.subsystem, { prelim_status: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["pending", "drafted", "reviewed", "approved", "na"].map((s) => (
                        <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Design Code / Standard</Label>
                  <Input
                    value={current.design_standard ?? ""}
                    onChange={(e) => patchRow(current.subsystem, { design_standard: e.target.value })}
                    placeholder="IS 3844 / NBC Part IV / NFPA 13"
                  />
                </div>
              </div>

              <div>
                <Label>Preliminary System Concept & Scope (Stage C)</Label>
                <Textarea
                  rows={2}
                  value={current.prelim_scope ?? ""}
                  onChange={(e) => patchRow(current.subsystem, { prelim_scope: e.target.value })}
                  placeholder="Riser zoning, landing valves, sprinkler hazard class, zone coverage..."
                />
              </div>

              <div className="border-t pt-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                  D) Detailed Hydraulic Calculations & Equipment Sizing
                </div>
                <div className="grid sm:grid-cols-4 gap-3">
                  <div>
                    <Label>Flow (LPM)</Label>
                    <Input
                      type="number"
                      value={current.flow_lpm ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { flow_lpm: e.target.value })}
                      placeholder="2850"
                    />
                  </div>
                  <div>
                    <Label>Pump Head (m)</Label>
                    <Input
                      type="number"
                      value={current.pump_head_m ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { pump_head_m: e.target.value })}
                      placeholder="88"
                    />
                  </div>
                  <div>
                    <Label>Residual Pressure (bar)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={current.residual_pressure_bar ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { residual_pressure_bar: e.target.value })}
                      placeholder="3.5"
                    />
                  </div>
                  <div>
                    <Label>Fire Tank (KL)</Label>
                    <Input
                      type="number"
                      value={current.tank_capacity_kl ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { tank_capacity_kl: e.target.value })}
                      placeholder="200"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 mt-3">
                  <div>
                    <Label>Main Electric Pump</Label>
                    <Input
                      value={current.main_pump_spec ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { main_pump_spec: e.target.value })}
                      placeholder="e.g. 2850 LPM @ 88m"
                    />
                  </div>
                  <div>
                    <Label>Jockey Pump</Label>
                    <Input
                      value={current.jockey_pump_spec ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { jockey_pump_spec: e.target.value })}
                      placeholder="e.g. 180 LPM @ 88m"
                    />
                  </div>
                  <div>
                    <Label>Diesel Standby Pump</Label>
                    <Input
                      value={current.diesel_standby_spec ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { diesel_standby_spec: e.target.value })}
                      placeholder="e.g. 2850 LPM @ 88m"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 mt-3">
                  <div>
                    <Label>Pipe Sizing & Schedule Summary</Label>
                    <Textarea
                      rows={2}
                      value={current.pipe_sizing_summary ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { pipe_sizing_summary: e.target.value })}
                      placeholder="Header 200 NB, Riser 150 NB (IS 1239 Heavy)..."
                    />
                  </div>
                  <div>
                    <Label>Equipment Sizing Notes</Label>
                    <Textarea
                      rows={2}
                      value={current.equipment_sizing_notes ?? ""}
                      onChange={(e) => patchRow(current.subsystem, { equipment_sizing_notes: e.target.value })}
                      placeholder="K-factor 80 sprinklers, 2-loop addressable FACP..."
                    />
                  </div>
                </div>
              </div>

              <div>
                <Label className="mb-1.5 block">Hydraulic Calculation Sheets / Pump Curves</Label>
                <DocumentList
                  paths={current.calc_sheet_paths ?? []}
                  folder={`design-flow/${flowId}/calcs/${current.subsystem}`}
                  onChange={async (next) => {
                    patchRow(current.subsystem, { calc_sheet_paths: next });
                    await saveRow.mutateAsync({ ...current, calc_sheet_paths: next });
                  }}
                />
              </div>

              <div className="flex justify-end">
                <Button size="sm" onClick={() => saveRow.mutate(current)} disabled={saveRow.isPending}>
                  <Save className="h-3.5 w-3.5 mr-1" /> Save {subLabel(current.subsystem)}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
