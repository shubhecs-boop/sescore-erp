import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { syncFscaComplianceAndHandover, transitionDesignStage } from "@/lib/design-flow.functions";
import {
  DEFAULT_FSCA_CHECKLIST,
  DEFAULT_FSPA_CHECKLIST,
  DRAWING_DISCIPLINES,
} from "@/lib/design-flow-spec";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { DocumentList } from "@/components/document-list";
import {
  AlertTriangle, Award, CalendarCheck, CheckCircle2, FileCheck2, Plus, RotateCcw, Save, ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

export function StatutoryApprovalPanel({
  mode,
  flow,
  stages,
  applications,
  observations,
  drawings,
  onReload,
}: {
  mode: "FSPA" | "FSCA";
  flow: any;
  stages: any[];
  applications: any[];
  observations: any[];
  drawings: any[];
  onReload: () => void;
}) {
  const transitionFn = useServerFn(transitionDesignStage);
  const syncFn = useServerFn(syncFscaComplianceAndHandover);

  const isFspa = mode === "FSPA";
  const obsStageCode = isFspa ? "H" : "P";
  const drawCat = isFspa ? "statutory_fspa" : "as_built";
  const relevantApps = applications.filter((a) => a.app_type === mode);
  const relevantObs = observations.filter((o) => o.stage_code === obsStageCode);
  const stageDrawings = drawings.filter((d) => d.stage_category === drawCat);

  const stageMap = Object.fromEntries(stages.map((s) => [s.stage_code, s]));

  // Active application form state (create new cycle or edit latest)
  const latestApp = relevantApps[relevantApps.length - 1] ?? null;
  const [appDraft, setAppDraft] = useState<any | null>(null);
  const [obsOpen, setObsOpen] = useState(false);
  const [newObs, setNewObs] = useState({ obs_no: "", category: "Fire Dept Scrutiny", description: "", drawing_id: "" });
  const [resolveTarget, setResolveTarget] = useState<any | null>(null);
  const [drawOpen, setDrawOpen] = useState(false);
  const [newDraw, setNewDraw] = useState({
    drawing_no: "",
    title: "",
    discipline: "Fire Protection (General)",
    current_revision: "R0",
  });

  const activeApp = appDraft ?? latestApp;

  const createCycle = useMutation({
    mutationFn: async () => {
      const db = supabase as any;
      const nextCycle = relevantApps.length + 1;
      const checklist = isFspa ? DEFAULT_FSPA_CHECKLIST : DEFAULT_FSCA_CHECKLIST;
      const { data, error } = await db
        .from("statutory_fire_applications")
        .insert({
          design_flow_id: flow.id,
          project_id: flow.project_id ?? null,
          app_type: mode,
          cycle_no: nextCycle,
          authority_name: "Gujarat Fire Safety / Municipal Fire Department",
          checklist,
          status: "draft",
        })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (created) => {
      toast.success(`${mode} Cycle #${created.cycle_no} created`);
      setAppDraft(created);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to create application"),
  });

  const saveApp = useMutation({
    mutationFn: async ({ app, nextStatus, stageAction }: { app: any; nextStatus?: string; stageAction?: { code: any; status: any } }) => {
      const db = supabase as any;
      const payload = {
        authority_name: app.authority_name || null,
        portal_ref_no: app.portal_ref_no || null,
        application_no: app.application_no || null,
        applied_date: app.applied_date || null,
        inspection_date: app.inspection_date || null,
        inspecting_officer: app.inspecting_officer || null,
        inspection_notes: app.inspection_notes || null,
        submission_date: app.submission_date || null,
        checklist: app.checklist ?? [],
        doc_paths: app.doc_paths ?? [],
        status: nextStatus ?? app.status,
        approval_no: app.approval_no || null,
        approved_date: app.approved_date || null,
        valid_until: app.valid_until || null,
        remarks: app.remarks || null,
      };
      const { error } = await db.from("statutory_fire_applications").update(payload).eq("id", app.id);
      if (error) throw error;
      if (stageAction) {
        await transitionFn({
          data: {
            flowId: flow.id,
            stageCode: stageAction.code,
            status: stageAction.status,
            notes: app.remarks || null,
          },
        });
      }
    },
    onSuccess: () => {
      toast.success(`${mode} application updated`);
      setAppDraft(null);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save"),
  });

  const addObservation = useMutation({
    mutationFn: async () => {
      if (!newObs.description.trim()) throw new Error("Observation description is required");
      const db = supabase as any;
      const { error } = await db.from("statutory_observations").insert({
        design_flow_id: flow.id,
        application_id: latestApp?.id ?? null,
        stage_code: obsStageCode,
        obs_no: newObs.obs_no.trim() || `OBS-${relevantObs.length + 1}`,
        category: newObs.category.trim() || "Scrutiny Remark",
        description: newObs.description.trim(),
        drawing_id: newObs.drawing_id || null,
        status: "open",
      });
      if (error) throw error;

      // Mark decision stage as observations
      await transitionFn({
        data: {
          flowId: flow.id,
          stageCode: isFspa ? "G" : "O",
          status: "observations",
        },
      });
    },
    onSuccess: () => {
      toast.success("Observation logged — workflow moved to resolution stage");
      setObsOpen(false);
      setNewObs({ obs_no: "", category: "Fire Dept Scrutiny", description: "", drawing_id: "" });
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const saveObsResolution = useMutation({
    mutationFn: async (obs: any) => {
      const db = supabase as any;
      const done = obs.status === "resolved" || obs.status === "verified";
      const { error } = await db
        .from("statutory_observations")
        .update({
          revision_ref: obs.revision_ref || null,
          drawing_id: obs.drawing_id || null,
          resolution_notes: obs.resolution_notes || null,
          evidence_paths: obs.evidence_paths ?? [],
          status: obs.status,
          resolved_at: done ? (obs.resolved_at ?? new Date().toISOString()) : null,
        })
        .eq("id", obs.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Observation updated");
      setResolveTarget(null);
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const addStageDrawing = useMutation({
    mutationFn: async () => {
      if (!newDraw.drawing_no.trim() || !newDraw.title.trim()) {
        throw new Error("Drawing # and Title are required");
      }
      const db = supabase as any;
      const { error } = await db.from("drawing_register").insert({
        project_id: flow.project_id ?? null,
        design_flow_id: flow.id,
        drawing_no: newDraw.drawing_no.trim(),
        title: newDraw.title.trim(),
        discipline: newDraw.discipline,
        current_revision: newDraw.current_revision || "R0",
        status: isFspa ? "for_review" : "as_built",
        stage_category: drawCat,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Drawing added");
      setDrawOpen(false);
      setNewDraw({ drawing_no: "", title: "", discipline: "Fire Protection (General)", current_revision: "R0" });
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const syncRenewal = useMutation({
    mutationFn: async () => {
      if (!activeApp?.valid_until) throw new Error("Enter Valid Until date first");
      return syncFn({
        data: {
          flowId: flow.id,
          projectId: flow.project_id ?? null,
          kind: "fsca_renewal",
          approvalNo: activeApp.approval_no ?? null,
          validUntil: activeApp.valid_until,
        },
      });
    },
    onSuccess: () => toast.success("Fire NOC renewal added to Admin → Compliance Calendar"),
    onError: (e: any) => toast.error(e?.message ?? "Sync failed"),
  });

  const syncAsBuiltHandover = useMutation({
    mutationFn: async () => {
      await transitionFn({
        data: { flowId: flow.id, stageCode: "R", status: "completed" },
      });
      if (flow.project_id) {
        await syncFn({
          data: {
            flowId: flow.id,
            projectId: flow.project_id,
            kind: "as_built_handover",
            remarks: `${stageDrawings.length} As-Built drawings synced from Design Flow`,
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Stage R completed & synced to Project Handover");
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const openObsCount = relevantObs.filter((o) => o.status === "open" || o.status === "in_progress").length;

  return (
    <div className="space-y-4">
      {/* Stage Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(isFspa ? ["E", "F", "G", "H", "I"] : ["M", "N", "O", "P", "Q", "R"]).map((code) => (
            <Badge key={code} variant="outline">
              {code}: {stageMap[code]?.status ?? "pending"}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => createCycle.mutate()} disabled={createCycle.isPending}>
            <Plus className="h-3.5 w-3.5 mr-1" /> New {mode} Cycle
          </Button>
          {isFspa ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => transitionFn({ data: { flowId: flow.id, stageCode: "E", status: "completed" } }).then(() => { toast.success("Stage E completed"); onReload(); })}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete Stage E (Statutory Drawings)
            </Button>
          ) : (
            <Button size="sm" onClick={() => syncAsBuiltHandover.mutate()} disabled={syncAsBuiltHandover.isPending}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete R (As-Built) & Sync Handover
            </Button>
          )}
        </div>
      </div>

      {/* Drawings for Stage E (Statutory) or Stage R (As-Built) */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm">
            {isFspa
              ? "E) Statutory Fire Safety Drawings (Gujarat Regulations)"
              : "R) As-Built Drawings (Final Installed Routing, Riser & Pump Room)"}
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setDrawOpen(true)}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Add Drawing
          </Button>
        </CardHeader>
        <CardContent>
          {stageDrawings.length === 0 ? (
            <div className="text-xs text-muted-foreground py-3">
              No {isFspa ? "statutory" : "as-built"} drawings recorded yet.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {stageDrawings.map((d) => (
                <div key={d.id} className="rounded border p-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold">{d.drawing_no} ({d.current_revision})</div>
                    <div className="truncate text-muted-foreground">{d.title}</div>
                  </div>
                  <Badge variant="outline" className="capitalize shrink-0">{String(d.status).replace(/_/g, " ")}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Application Form */}
      {!activeApp ? (
        <Card className="p-6 text-center space-y-2">
          <ShieldCheck className="h-8 w-8 mx-auto text-primary" />
          <div className="font-medium">No {mode} Application started yet</div>
          <p className="text-xs text-muted-foreground">
            Create {mode} Application Cycle #1 to track forms, checklist, uploads, inspections & approval NOC.
          </p>
          <Button size="sm" onClick={() => createCycle.mutate()}>Start {mode} Application</Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-primary" />
                {isFspa ? "F–I) FSPA Application & Approval" : "M–Q) FSCA Application, Inspection & Approval"}
                <Badge variant="secondary">Cycle #{activeApp.cycle_no}</Badge>
              </CardTitle>
              <Badge variant="outline" className="capitalize">{String(activeApp.status).replace(/_/g, " ")}</Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              {relevantApps.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {relevantApps.map((a) => (
                    <Button
                      key={a.id}
                      size="sm"
                      variant={activeApp.id === a.id ? "default" : "outline"}
                      onClick={() => setAppDraft(a)}
                    >
                      Cycle #{a.cycle_no} ({a.status})
                    </Button>
                  ))}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label>Fire Authority / Jurisdiction</Label>
                  <Input
                    value={activeApp.authority_name ?? ""}
                    onChange={(e) => setAppDraft({ ...activeApp, authority_name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Portal / Application Ref No.</Label>
                  <Input
                    value={activeApp.application_no ?? ""}
                    onChange={(e) => setAppDraft({ ...activeApp, application_no: e.target.value })}
                    placeholder="e.g. GUJ-FSPA-2026-0142"
                  />
                </div>
                <div>
                  <Label>Applied Date</Label>
                  <Input
                    type="date"
                    value={activeApp.applied_date ?? ""}
                    onChange={(e) => setAppDraft({ ...activeApp, applied_date: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Portal Tracking ID</Label>
                  <Input
                    value={activeApp.portal_ref_no ?? ""}
                    onChange={(e) => setAppDraft({ ...activeApp, portal_ref_no: e.target.value })}
                  />
                </div>
              </div>

              {!isFspa && (
                <div className="grid sm:grid-cols-3 gap-3 border-t pt-3">
                  <div>
                    <Label>N) Fire Dept Inspection Date</Label>
                    <Input
                      type="date"
                      value={activeApp.inspection_date ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, inspection_date: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Inspecting Officer</Label>
                    <Input
                      value={activeApp.inspecting_officer ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, inspecting_officer: e.target.value })}
                      placeholder="CFO / Fire Officer"
                    />
                  </div>
                  <div>
                    <Label>O) FSCA Final Submission Date</Label>
                    <Input
                      type="date"
                      value={activeApp.submission_date ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, submission_date: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Label>Inspection Notes / Witness Remarks</Label>
                    <Textarea
                      rows={2}
                      value={activeApp.inspection_notes ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, inspection_notes: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label className="mb-1.5 block">
                  {isFspa ? "F) FSPA Forms, Drawings & Checklist" : "M) FSCA Compliance Docs & Test Reports Checklist"}
                </Label>
                <div className="space-y-1.5">
                  {(Array.isArray(activeApp.checklist) ? activeApp.checklist : []).map((item: any, idx: number) => (
                    <label key={item.key ?? idx} className="flex items-center gap-2 rounded border p-2 text-xs cursor-pointer hover:bg-muted/30">
                      <Checkbox
                        checked={!!item.done}
                        onCheckedChange={(v) => {
                          const next = [...(activeApp.checklist ?? [])];
                          next[idx] = { ...item, done: !!v };
                          setAppDraft({ ...activeApp, checklist: next });
                        }}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <Label className="mb-1.5 block">
                  {isFspa ? "FSPA Supporting Documents" : "FSCA Test Reports, OEM & Compliance Certificates"}
                </Label>
                <DocumentList
                  paths={activeApp.doc_paths ?? []}
                  folder={`design-flow/${flow.id}/${mode.toLowerCase()}-c${activeApp.cycle_no}`}
                  onChange={async (next) => {
                    const updated = { ...activeApp, doc_paths: next };
                    setAppDraft(updated);
                    await saveApp.mutateAsync({ app: updated });
                  }}
                />
              </div>

              {/* Approval Block (I or Q) */}
              <div className="rounded-lg border bg-emerald-500/5 p-3 space-y-3">
                <div className="text-xs font-semibold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <Award className="h-4 w-4" />
                  {isFspa ? "I) FSPA Approval Received" : "Q) FSCA Approval (Fire NOC Certificate)"}
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <div>
                    <Label>Approval / NOC No.</Label>
                    <Input
                      value={activeApp.approval_no ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, approval_no: e.target.value })}
                      placeholder="NOC/FSCA/..."
                    />
                  </div>
                  <div>
                    <Label>Approved Date</Label>
                    <Input
                      type="date"
                      value={activeApp.approved_date ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, approved_date: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Valid Until (Renewal)</Label>
                    <Input
                      type="date"
                      value={activeApp.valid_until ?? ""}
                      onChange={(e) => setAppDraft({ ...activeApp, valid_until: e.target.value })}
                    />
                  </div>
                </div>
                {!isFspa && activeApp.valid_until && (
                  <Button size="sm" variant="outline" onClick={() => syncRenewal.mutate()} disabled={syncRenewal.isPending}>
                    <CalendarCheck className="h-3.5 w-3.5 mr-1" /> Sync Renewal to Compliance Calendar
                  </Button>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => saveApp.mutate({ app: activeApp })} disabled={saveApp.isPending}>
                  <Save className="h-3.5 w-3.5 mr-1" /> Save Draft
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    saveApp.mutate({
                      app: activeApp,
                      nextStatus: "applied",
                      stageAction: { code: isFspa ? "F" : "M", status: "submitted" },
                    })
                  }
                >
                  Submit {mode} ({isFspa ? "F→G" : "M→N"})
                </Button>
                {!isFspa && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      saveApp.mutate({
                        app: activeApp,
                        nextStatus: "under_scrutiny",
                        stageAction: { code: "O", status: "submitted" },
                      })
                    }
                  >
                    Record Inspection & FSCA Submission (N→O)
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() =>
                    saveApp.mutate({
                      app: activeApp,
                      nextStatus: "approved",
                      stageAction: { code: isFspa ? "G" : "Q", status: "approved" },
                    })
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Approve {mode} ({isFspa ? "G→I" : "Q"})
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Observation Loop Panel (H or P) */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                {isFspa
                  ? "H) Resolve Observations / Revise Drawing"
                  : "P) Resolve Observations & Complete Compliance"}
              </CardTitle>
              <Button size="sm" variant="outline" onClick={() => setObsOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Log Obs
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground rounded border p-2 bg-muted/30">
                <span>Open observations: <b>{openObsCount}</b> / {relevantObs.length}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={openObsCount > 0 || relevantObs.length === 0}
                  onClick={() =>
                    transitionFn({
                      data: { flowId: flow.id, stageCode: obsStageCode, status: "completed" },
                    }).then(() => {
                      toast.success(isFspa ? "Looped back to F (FSPA Resubmission)" : "Looped back to N (Fire Dept Re-Inspection)");
                      onReload();
                    })
                  }
                >
                  <RotateCcw className="h-3 w-3 mr-1" />
                  {isFspa ? "Resubmit FSPA (→ F)" : "Re-Inspect (→ N)"}
                </Button>
              </div>

              {relevantObs.length === 0 ? (
                <div className="text-xs text-muted-foreground text-center py-8 border rounded-md">
                  No observations logged. If Fire Dept raises queries, click <b>Log Obs</b> to track & resolve them.
                </div>
              ) : (
                <div className="space-y-2">
                  {relevantObs.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-md border p-2.5 text-xs space-y-1 hover:bg-muted/30 cursor-pointer"
                      onClick={() => setResolveTarget({ ...o })}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold">{o.obs_no} · {o.category}</span>
                        <Badge variant={o.status === "resolved" || o.status === "verified" ? "default" : "destructive"} className="capitalize text-[10px]">
                          {o.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <div className="text-sm">{o.description}</div>
                      {o.revision_ref && (
                        <div className="text-muted-foreground">Revised Ref: <span className="font-mono">{o.revision_ref}</span></div>
                      )}
                      {o.resolution_notes && (
                        <div className="text-emerald-700 dark:text-emerald-300">Action: {o.resolution_notes}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add Observation Drawer */}
      <Drawer open={obsOpen} onOpenChange={setObsOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Log {mode} Observation (Stage {obsStageCode})</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Obs #</Label>
                <Input value={newObs.obs_no} onChange={(e) => setNewObs((s) => ({ ...s, obs_no: e.target.value }))} placeholder={`OBS-${relevantObs.length + 1}`} />
              </div>
              <div>
                <Label>Category</Label>
                <Input value={newObs.category} onChange={(e) => setNewObs((s) => ({ ...s, category: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Observation Description *</Label>
              <Textarea
                rows={3}
                value={newObs.description}
                onChange={(e) => setNewObs((s) => ({ ...s, description: e.target.value }))}
                placeholder="e.g. Revise refuge area fire door swing / relocate terrace tank booster pump..."
              />
            </div>
            <div>
              <Label>Affected Drawing (optional)</Label>
              <Select
                value={newObs.drawing_id || "__none__"}
                onValueChange={(v) => setNewObs((s) => ({ ...s, drawing_id: v === "__none__" ? "" : v }))}
              >
                <SelectTrigger><SelectValue placeholder="Select drawing" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— None —</SelectItem>
                  {drawings.map((d) => <SelectItem key={d.id} value={d.id}>{d.drawing_no} — {d.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setObsOpen(false)}>Cancel</Button>
            <Button onClick={() => addObservation.mutate()} disabled={addObservation.isPending}>Log Observation</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Resolve Observation Drawer */}
      <Drawer open={!!resolveTarget} onOpenChange={(o) => !o && setResolveTarget(null)}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Resolve {resolveTarget?.obs_no}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            {resolveTarget && (
              <>
                <div className="rounded border p-2.5 text-sm bg-muted/30">{resolveTarget.description}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Status</Label>
                    <Select
                      value={resolveTarget.status}
                      onValueChange={(v) => setResolveTarget((s: any) => ({ ...s, status: v }))}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["open", "in_progress", "resolved", "verified"].map((st) => (
                          <SelectItem key={st} value={st} className="capitalize">{st.replace(/_/g, " ")}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Revised Drawing Ref</Label>
                    <Input
                      value={resolveTarget.revision_ref ?? ""}
                      onChange={(e) => setResolveTarget((s: any) => ({ ...s, revision_ref: e.target.value }))}
                      placeholder="e.g. R2"
                    />
                  </div>
                </div>
                <div>
                  <Label>Resolution / Compliance Action</Label>
                  <Textarea
                    rows={3}
                    value={resolveTarget.resolution_notes ?? ""}
                    onChange={(e) => setResolveTarget((s: any) => ({ ...s, resolution_notes: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Revised Drawing / Site Rectification Evidence</Label>
                  <DocumentList
                    paths={resolveTarget.evidence_paths ?? []}
                    folder={`design-flow/${flow.id}/obs-${resolveTarget.id}`}
                    onChange={(next) => setResolveTarget((s: any) => ({ ...s, evidence_paths: next }))}
                  />
                </div>
              </>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setResolveTarget(null)}>Cancel</Button>
            <Button onClick={() => saveObsResolution.mutate(resolveTarget)} disabled={saveObsResolution.isPending}>
              <Save className="h-3.5 w-3.5 mr-1" /> Save Resolution
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Add Drawing Drawer */}
      <Drawer open={drawOpen} onOpenChange={setDrawOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{isFspa ? "Add Statutory Fire Drawing (Stage E)" : "Add As-Built Drawing (Stage R)"}</DrawerTitle>
          </DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Drawing # *</Label>
                <Input
                  value={newDraw.drawing_no}
                  onChange={(e) => setNewDraw((s) => ({ ...s, drawing_no: e.target.value }))}
                  placeholder={isFspa ? "FP-STAT-001" : "FP-AB-001"}
                />
              </div>
              <div>
                <Label>Revision</Label>
                <Input value={newDraw.current_revision} onChange={(e) => setNewDraw((s) => ({ ...s, current_revision: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Discipline</Label>
              <Select value={newDraw.discipline} onValueChange={(v) => setNewDraw((s) => ({ ...s, discipline: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DRAWING_DISCIPLINES.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Title *</Label>
              <Input
                value={newDraw.title}
                onChange={(e) => setNewDraw((s) => ({ ...s, title: e.target.value }))}
                placeholder={isFspa ? "Fire Safety Plan — Ground & Typical Floor" : "As-Built Installed Hydrant & Riser Routing"}
              />
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setDrawOpen(false)}>Cancel</Button>
            <Button onClick={() => addStageDrawing.mutate()} disabled={addStageDrawing.isPending}>Save Drawing</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
