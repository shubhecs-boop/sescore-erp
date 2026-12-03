import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { transitionDesignStage } from "@/lib/design-flow.functions";
import { FIRE_SUBSYSTEMS, OCCUPANCY_CLASSES } from "@/lib/design-flow-spec";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocumentList } from "@/components/document-list";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

export function StageAAndBPanel({
  flow,
  stages,
  onReload,
}: {
  flow: any;
  stages: any[];
  onReload: () => void;
}) {
  const transitionFn = useServerFn(transitionDesignStage);
  const stageA = stages.find((s) => s.stage_code === "A");
  const stageB = stages.find((s) => s.stage_code === "B");

  const [tenderInputs, setTenderInputs] = useState({
    drawings_received: false,
    boq_received: false,
    specs_received: false,
    scope_clarified: false,
    remarks: "",
  });

  const [siteForm, setSiteForm] = useState({
    building_name: "",
    occupancy_class: "",
    building_height_m: "",
    built_up_area_sqm: "",
    floors_above_ground: "",
    basements: "0",
    applicable_regulation: "Gujarat Fire Prevention & Life Safety Measures Act / GDCR / NBC Part IV",
    fire_requirements: {} as Record<string, boolean>,
    site_review_notes: "",
  });

  useEffect(() => {
    if (!flow) return;
    const ti = (flow.tender_inputs ?? {}) as Record<string, any>;
    setTenderInputs({
      drawings_received: !!ti.drawings_received,
      boq_received: !!ti.boq_received,
      specs_received: !!ti.specs_received,
      scope_clarified: !!ti.scope_clarified,
      remarks: ti.remarks ?? "",
    });
    setSiteForm({
      building_name: flow.building_name ?? "",
      occupancy_class: flow.occupancy_class ?? "",
      building_height_m: flow.building_height_m != null ? String(flow.building_height_m) : "",
      built_up_area_sqm: flow.built_up_area_sqm != null ? String(flow.built_up_area_sqm) : "",
      floors_above_ground: flow.floors_above_ground != null ? String(flow.floors_above_ground) : "",
      basements: flow.basements != null ? String(flow.basements) : "0",
      applicable_regulation: flow.applicable_regulation ?? "Gujarat Fire Prevention & Life Safety Measures Act / GDCR / NBC Part IV",
      fire_requirements: (flow.fire_requirements ?? {}) as Record<string, boolean>,
      site_review_notes: stageB?.notes ?? "",
    });
  }, [flow, stageB?.notes]);

  const saveStageA = useMutation({
    mutationFn: async (complete: boolean) => {
      const db = supabase as any;
      const { error } = await db
        .from("design_flows")
        .update({ tender_inputs: tenderInputs })
        .eq("id", flow.id);
      if (error) throw error;
      await transitionFn({
        data: {
          flowId: flow.id,
          stageCode: "A",
          status: complete ? "completed" : "in_progress",
          notes: tenderInputs.remarks || null,
          data: tenderInputs,
        },
      });
    },
    onSuccess: (_d, complete) => {
      toast.success(complete ? "Stage A completed" : "Stage A saved");
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save Stage A"),
  });

  const saveStageB = useMutation({
    mutationFn: async (complete: boolean) => {
      const db = supabase as any;
      const payload = {
        building_name: siteForm.building_name.trim() || null,
        occupancy_class: siteForm.occupancy_class || null,
        building_height_m: siteForm.building_height_m === "" ? null : Number(siteForm.building_height_m),
        built_up_area_sqm: siteForm.built_up_area_sqm === "" ? null : Number(siteForm.built_up_area_sqm),
        floors_above_ground: siteForm.floors_above_ground === "" ? null : Number(siteForm.floors_above_ground),
        basements: siteForm.basements === "" ? 0 : Number(siteForm.basements),
        applicable_regulation: siteForm.applicable_regulation.trim() || null,
        fire_requirements: siteForm.fire_requirements,
      };
      const { error } = await db.from("design_flows").update(payload).eq("id", flow.id);
      if (error) throw error;

      // Sync subsystem applicability flags into design_engineering_calcs
      for (const sub of FIRE_SUBSYSTEMS) {
        if (sub.key in siteForm.fire_requirements) {
          await db
            .from("design_engineering_calcs")
            .update({ is_applicable: !!siteForm.fire_requirements[sub.key] })
            .eq("design_flow_id", flow.id)
            .eq("subsystem", sub.key);
        }
      }

      await transitionFn({
        data: {
          flowId: flow.id,
          stageCode: "B",
          status: complete ? "completed" : "in_progress",
          notes: siteForm.site_review_notes || null,
          data: payload,
        },
      });
    },
    onSuccess: (_d, complete) => {
      toast.success(complete ? "Stage B completed" : "Stage B saved");
      onReload();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save Stage B"),
  });

  const updateAttachments = async (stageCode: "A" | "B", next: string[]) => {
    await transitionFn({
      data: {
        flowId: flow.id,
        stageCode,
        status: (stageCode === "A" ? stageA?.status : stageB?.status) ?? "in_progress",
        attachments: next,
      },
    });
    onReload();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">A) Tender Stage — Drawings, BOQ, Specs & Scope</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              ["drawings_received", "Tender Drawings Received"],
              ["boq_received", "Tender BOQ Received"],
              ["specs_received", "Technical Specifications Received"],
              ["scope_clarified", "Scope & Battery Limits Clarified"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 rounded-md border p-2.5 cursor-pointer hover:bg-muted/30">
                <Checkbox
                  checked={!!(tenderInputs as any)[key]}
                  onCheckedChange={(v) => setTenderInputs((s) => ({ ...s, [key]: !!v }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div>
            <Label>Scope Notes / Discrepancies</Label>
            <Textarea
              rows={3}
              value={tenderInputs.remarks}
              onChange={(e) => setTenderInputs((s) => ({ ...s, remarks: e.target.value }))}
              placeholder="Missing drawings, BOQ vs spec mismatches, exclusions..."
            />
          </div>

          <div>
            <Label className="mb-1.5 block">Tender Input Package (Drawings / BOQ / Specs)</Label>
            <DocumentList
              paths={stageA?.attachments ?? []}
              folder={`design-flow/${flow.id}/stage-A`}
              onChange={(next) => updateAttachments("A", next)}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={() => saveStageA.mutate(false)} disabled={saveStageA.isPending}>
              {saveStageA.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
              Save Draft
            </Button>
            <Button size="sm" onClick={() => saveStageA.mutate(true)} disabled={saveStageA.isPending}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              Mark Stage A Done
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">B) Tender Study & Site Review — Building & Fire Reqs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Building / Tower Name</Label>
              <Input
                value={siteForm.building_name}
                onChange={(e) => setSiteForm((s) => ({ ...s, building_name: e.target.value }))}
                placeholder="e.g. Tower A + Basement"
              />
            </div>
            <div>
              <Label>Occupancy Classification (NBC)</Label>
              <Select
                value={siteForm.occupancy_class}
                onValueChange={(v) => setSiteForm((s) => ({ ...s, occupancy_class: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Select occupancy" /></SelectTrigger>
                <SelectContent>
                  {OCCUPANCY_CLASSES.map((o) => (
                    <SelectItem key={o} value={o}>{o}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Building Height (m)</Label>
              <Input
                type="number"
                step="0.1"
                value={siteForm.building_height_m}
                onChange={(e) => setSiteForm((s) => ({ ...s, building_height_m: e.target.value }))}
                placeholder="e.g. 45.0"
              />
            </div>
            <div>
              <Label>Built-up Area (sq.m)</Label>
              <Input
                type="number"
                step="0.1"
                value={siteForm.built_up_area_sqm}
                onChange={(e) => setSiteForm((s) => ({ ...s, built_up_area_sqm: e.target.value }))}
                placeholder="e.g. 24500"
              />
            </div>
            <div>
              <Label>Floors Above Ground</Label>
              <Input
                type="number"
                value={siteForm.floors_above_ground}
                onChange={(e) => setSiteForm((s) => ({ ...s, floors_above_ground: e.target.value }))}
                placeholder="e.g. 14"
              />
            </div>
            <div>
              <Label>Basements</Label>
              <Input
                type="number"
                value={siteForm.basements}
                onChange={(e) => setSiteForm((s) => ({ ...s, basements: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <Label>Applicable Fire Regulations</Label>
            <Input
              value={siteForm.applicable_regulation}
              onChange={(e) => setSiteForm((s) => ({ ...s, applicable_regulation: e.target.value }))}
            />
          </div>

          <div>
            <Label className="mb-1.5 block">Required Fire Protection Subsystems</Label>
            <div className="grid sm:grid-cols-2 gap-2 text-xs">
              {FIRE_SUBSYSTEMS.map((sub) => (
                <label key={sub.key} className="flex items-center gap-2 rounded border p-2 cursor-pointer hover:bg-muted/30">
                  <Checkbox
                    checked={siteForm.fire_requirements[sub.key] ?? true}
                    onCheckedChange={(v) =>
                      setSiteForm((s) => ({
                        ...s,
                        fire_requirements: { ...s.fire_requirements, [sub.key]: !!v },
                      }))
                    }
                  />
                  <span>{sub.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <Label>Site Review & Statutory Notes</Label>
            <Textarea
              rows={2}
              value={siteForm.site_review_notes}
              onChange={(e) => setSiteForm((s) => ({ ...s, site_review_notes: e.target.value }))}
              placeholder="Access width, refuge floor rules, municipal water connection..."
            />
          </div>

          <div>
            <Label className="mb-1.5 block">Site Review / Building Plan Attachments</Label>
            <DocumentList
              paths={stageB?.attachments ?? []}
              folder={`design-flow/${flow.id}/stage-B`}
              onChange={(next) => updateAttachments("B", next)}
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={() => saveStageB.mutate(false)} disabled={saveStageB.isPending}>
              <Save className="h-3.5 w-3.5 mr-1" />
              Save Study
            </Button>
            <Button size="sm" onClick={() => saveStageB.mutate(true)} disabled={saveStageB.isPending}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              Mark Stage B Done
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
