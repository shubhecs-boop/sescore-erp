import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { initDesignFlow, transitionDesignStage } from "@/lib/design-flow.functions";
import {
  STAGE_STATUS_META,
  stageDefByCode,
  type DesignStageCode,
  type DesignStageStatus,
} from "@/lib/design-flow-spec";
import { DesignFlowChart, type DesignStageRow } from "./DesignFlowChart";
import { StageAAndBPanel } from "./StageAAndBPanel";
import { EngineeringCalcsPanel } from "./EngineeringCalcsPanel";
import { CoordinationPanel } from "./CoordinationPanel";
import { StatutoryApprovalPanel } from "./StatutoryApprovalPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocumentList } from "@/components/document-list";
import { Loader2, Flame, Save, PlayCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export function DesignFlowWorkbench({
  projectId,
  tenderId,
  flowId,
  flowName,
  tenderOnly = false,
}: {
  projectId?: string;
  tenderId?: string;
  flowId?: string;
  flowName?: string;
  tenderOnly?: boolean;
}) {
  const qc = useQueryClient();
  const initFn = useServerFn(initDesignFlow);
  const transitionFn = useServerFn(transitionDesignStage);

  const [tab, setTab] = useState<string>("flowchart");
  const [selectedCode, setSelectedCode] = useState<DesignStageCode>("A");
  const [inspector, setInspector] = useState<{
    status: DesignStageStatus;
    assigned_to: string;
    target_date: string;
    notes: string;
    attachments: string[];
  }>({
    status: "pending",
    assigned_to: "",
    target_date: "",
    notes: "",
    attachments: [],
  });

  const qKey = ["design-flow-bundle", flowId ?? projectId ?? tenderId ?? "none"];

  const { data: bundle, isLoading, refetch } = useQuery({
    queryKey: qKey,
    enabled: !!(flowId || projectId || tenderId),
    queryFn: async () => {
      const db = supabase as any;
      let flowQuery = db.from("design_flows").select("*");
      if (flowId) flowQuery = flowQuery.eq("id", flowId);
      else if (projectId) flowQuery = flowQuery.eq("project_id", projectId);
      else if (tenderId) flowQuery = flowQuery.eq("tender_id", tenderId);

      const { data: flow, error: fErr } = await flowQuery.maybeSingle();
      if (fErr) throw fErr;
      if (!flow) return null;

      const [stagesRes, calcsRes, appsRes, obsRes, coordRes, drawRes, profRes] = await Promise.all([
        db.from("design_flow_stages").select("*").eq("design_flow_id", flow.id).order("sort_order"),
        db.from("design_engineering_calcs").select("*").eq("design_flow_id", flow.id).order("subsystem"),
        db.from("statutory_fire_applications").select("*").eq("design_flow_id", flow.id).order("app_type").order("cycle_no"),
        db.from("statutory_observations").select("*").eq("design_flow_id", flow.id).order("created_at", { ascending: false }),
        db.from("drawing_coordinations").select("*").eq("design_flow_id", flow.id).order("discipline"),
        flow.project_id
          ? db.from("drawing_register").select("*").or(`design_flow_id.eq.${flow.id},project_id.eq.${flow.project_id}`).order("drawing_no")
          : db.from("drawing_register").select("*").eq("design_flow_id", flow.id).order("drawing_no"),
        supabase.from("profiles").select("id,full_name,email").order("full_name"),
      ]);

      return {
        flow,
        stages: (stagesRes.data ?? []) as DesignStageRow[],
        calcs: calcsRes.data ?? [],
        applications: appsRes.data ?? [],
        observations: obsRes.data ?? [],
        coordinations: coordRes.data ?? [],
        drawings: drawRes.data ?? [],
        profiles: profRes.data ?? [],
      };
    },
  });

  useEffect(() => {
    if (!bundle?.stages?.length) return;
    const row = bundle.stages.find((s) => s.stage_code === selectedCode) ?? bundle.stages[0];
    if (!row) return;
    setInspector({
      status: row.status,
      assigned_to: row.assigned_to ?? "",
      target_date: row.target_date ?? "",
      notes: row.notes ?? "",
      attachments: row.attachments ?? [],
    });
  }, [bundle, selectedCode]);

  const initMut = useMutation({
    mutationFn: () => initFn({ data: { projectId: projectId ?? null, tenderId: tenderId ?? null, flowName } }),
    onSuccess: (res) => {
      toast.success(
        res.promotedFromTender
          ? "Design Flow promoted from linked Tender (A–B carried over!)"
          : "Design Flow (Stages A–R) initialized",
      );
      qc.invalidateQueries({ queryKey: qKey });
      if (projectId) qc.invalidateQueries({ queryKey: ["project-bundle", projectId] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to initialize Design Flow"),
  });

  const saveInspector = useMutation({
    mutationFn: () =>
      transitionFn({
        data: {
          flowId: bundle!.flow.id,
          stageCode: selectedCode,
          status: inspector.status,
          assignedTo: inspector.assigned_to || null,
          targetDate: inspector.target_date || null,
          notes: inspector.notes || null,
          attachments: inspector.attachments,
        },
      }),
    onSuccess: () => {
      toast.success(`Stage ${selectedCode} updated`);
      refetch();
      if (projectId) qc.invalidateQueries({ queryKey: ["project-bundle", projectId] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to update stage"),
  });

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading Design Flow…
      </div>
    );
  }

  if (!bundle) {
    return (
      <Card className="p-8 text-center space-y-3">
        <Flame className="h-10 w-10 text-primary mx-auto" />
        <h3 className="text-lg font-semibold">Fire Protection & Statutory Design Flow (A–R)</h3>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto">
          Track the full engineering lifecycle: Tender Drawings & Site Study (A–B), Preliminary & Hydraulic Calculations (C–D),
          Gujarat FSPA Application & Observation Loop (E–I), Shop Drawings & 5-Discipline Coordination (K–L),
          FSCA Inspection & NOC (M–Q), and As-Built Handover (R).
        </p>
        <Button onClick={() => initMut.mutate()} disabled={initMut.isPending}>
          {initMut.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlayCircle className="h-4 w-4 mr-2" />}
          Initialize Design Flow (A–R)
        </Button>
      </Card>
    );
  }

  const { flow, stages, calcs, applications, observations, coordinations, drawings, profiles } = bundle;
  const activeDef = stageDefByCode(selectedCode);

  function jumpToStageTab(code: DesignStageCode) {
    setSelectedCode(code);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Flame className="h-4 w-4 text-primary" />
            <span className="font-semibold">{flow.flow_name}</span>
            <Badge variant="outline" className="font-mono">Stage {flow.current_stage}</Badge>
            <Badge className="capitalize">{String(flow.overall_status).replace(/_/g, " ")}</Badge>
          </div>
          <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3">
            {flow.occupancy_class && <span>Occupancy: {flow.occupancy_class}</span>}
            {flow.building_height_m != null && <span>Height: {flow.building_height_m} m</span>}
            {flow.built_up_area_sqm != null && <span>Area: {flow.built_up_area_sqm} sq.m</span>}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {["A", "B"].includes(selectedCode) && (
            <Button size="sm" variant="outline" onClick={() => setTab("tender")}>Open A–B Form</Button>
          )}
          {["C", "D"].includes(selectedCode) && (
            <Button size="sm" variant="outline" onClick={() => setTab("engineering")}>Open C–D Calcs</Button>
          )}
          {!tenderOnly && ["E", "F", "G", "H", "I"].includes(selectedCode) && (
            <Button size="sm" variant="outline" onClick={() => setTab("fspa")}>Open FSPA Workbench</Button>
          )}
          {!tenderOnly && ["K", "L"].includes(selectedCode) && (
            <Button size="sm" variant="outline" onClick={() => setTab("coordination")}>Open Shop & Coord</Button>
          )}
          {!tenderOnly && ["M", "N", "O", "P", "Q", "R"].includes(selectedCode) && (
            <Button size="sm" variant="outline" onClick={() => setTab("fsca")}>Open FSCA & As-Built</Button>
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="flowchart">Flow Chart (A–R)</TabsTrigger>
          <TabsTrigger value="tender">A–B) Tender & Site Study</TabsTrigger>
          <TabsTrigger value="engineering">C–D) Preliminary & Calcs</TabsTrigger>
          {!tenderOnly && <TabsTrigger value="fspa">E–I) Gujarat FSPA</TabsTrigger>}
          {!tenderOnly && <TabsTrigger value="coordination">K–L) Shop & MEP Coord</TabsTrigger>}
          {!tenderOnly && <TabsTrigger value="fsca">M–R) FSCA & As-Built</TabsTrigger>}
        </TabsList>

        <TabsContent value="flowchart" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8">
              <DesignFlowChart
                stages={stages}
                currentStage={flow.current_stage}
                selectedCode={selectedCode}
                onSelectStage={jumpToStageTab}
                tenderOnly={tenderOnly}
              />
            </div>

            <Card className="xl:col-span-4 h-fit">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    Stage {selectedCode}) {activeDef?.title}
                  </CardTitle>
                  <Badge variant="outline" className={STAGE_STATUS_META[inspector.status]?.badgeClass}>
                    {STAGE_STATUS_META[inspector.status]?.label}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{activeDef?.subtitle}</p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Status</Label>
                  <Select
                    value={inspector.status}
                    onValueChange={(v) => setInspector((s) => ({ ...s, status: v as DesignStageStatus }))}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STAGE_STATUS_META).map(([k, m]) => (
                        <SelectItem key={k} value={k}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Stage Owner</Label>
                    <Select
                      value={inspector.assigned_to || "__none__"}
                      onValueChange={(v) => setInspector((s) => ({ ...s, assigned_to: v === "__none__" ? "" : v }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— Unassigned —</SelectItem>
                        {profiles.map((p: any) => (
                          <SelectItem key={p.id} value={p.id}>{p.full_name ?? p.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Target Date</Label>
                    <Input
                      type="date"
                      value={inspector.target_date}
                      onChange={(e) => setInspector((s) => ({ ...s, target_date: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <Label>Remarks / Action Notes</Label>
                  <Textarea
                    rows={3}
                    value={inspector.notes}
                    onChange={(e) => setInspector((s) => ({ ...s, notes: e.target.value }))}
                  />
                </div>

                <div>
                  <Label className="mb-1.5 block">Stage Deliverables / Attachments</Label>
                  <DocumentList
                    paths={inspector.attachments}
                    folder={`design-flow/${flow.id}/stage-${selectedCode}`}
                    onChange={(next) => setInspector((s) => ({ ...s, attachments: next }))}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => saveInspector.mutate()} disabled={saveInspector.isPending}>
                    <Save className="h-3.5 w-3.5 mr-1" /> Save Stage
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setInspector((s) => ({ ...s, status: "completed" }));
                      transitionFn({
                        data: {
                          flowId: flow.id,
                          stageCode: selectedCode,
                          status: "completed",
                          assignedTo: inspector.assigned_to || null,
                          targetDate: inspector.target_date || null,
                          notes: inspector.notes || null,
                          attachments: inspector.attachments,
                        },
                      }).then(() => {
                        toast.success(`Stage ${selectedCode} completed`);
                        refetch();
                      });
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete & Advance
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="tender">
          <StageAAndBPanel flow={flow} stages={stages} onReload={refetch} />
        </TabsContent>

        <TabsContent value="engineering">
          <EngineeringCalcsPanel flowId={flow.id} calcs={calcs} stages={stages} onReload={refetch} />
        </TabsContent>

        {!tenderOnly && (
          <>
            <TabsContent value="fspa">
              <StatutoryApprovalPanel
                mode="FSPA"
                flow={flow}
                stages={stages}
                applications={applications}
                observations={observations}
                drawings={drawings}
                onReload={refetch}
              />
            </TabsContent>

            <TabsContent value="coordination">
              <CoordinationPanel
                flow={flow}
                stages={stages}
                drawings={drawings}
                coordinations={coordinations}
                onReload={refetch}
              />
            </TabsContent>

            <TabsContent value="fsca">
              <StatutoryApprovalPanel
                mode="FSCA"
                flow={flow}
                stages={stages}
                applications={applications}
                observations={observations}
                drawings={drawings}
                onReload={refetch}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
