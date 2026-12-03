import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  COORDINATION_DISCIPLINES,
  DESIGN_STAGES,
  FIRE_SUBSYSTEMS,
  type DesignStageCode,
} from "./design-flow-spec";

const STAGE_CODES = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I",
  "K", "L", "M", "N", "O", "P", "Q", "R",
] as const;

const STAGE_STATUSES = [
  "pending", "in_progress", "submitted", "observations", "approved", "completed", "na",
] as const;

async function seedFlowChildren(db: any, flowId: string, initialActiveCode: DesignStageCode = "A") {
  const stageRows = DESIGN_STAGES.map((s) => ({
    design_flow_id: flowId,
    stage_code: s.code,
    sort_order: s.sortOrder,
    phase: s.phase,
    title: s.title,
    description: s.subtitle,
    status: s.code === initialActiveCode ? "in_progress" : "pending",
  }));

  await db
    .from("design_flow_stages")
    .upsert(stageRows, { onConflict: "design_flow_id,stage_code", ignoreDuplicates: true });

  const calcRows = FIRE_SUBSYSTEMS.map((sub) => ({
    design_flow_id: flowId,
    subsystem: sub.key,
    is_applicable: true,
    prelim_status: "pending",
    design_standard: sub.defaultStd,
  }));

  await db
    .from("design_engineering_calcs")
    .upsert(calcRows, { onConflict: "design_flow_id,subsystem", ignoreDuplicates: true });

  const { data: existingCoord } = await db
    .from("drawing_coordinations")
    .select("id")
    .eq("design_flow_id", flowId)
    .limit(1);

  if (!existingCoord?.length) {
    const coordRows = COORDINATION_DISCIPLINES.map((disc) => ({
      design_flow_id: flowId,
      discipline: disc,
      package_name: "Fire Protection Shop Drawings",
      status: "pending",
    }));
    await db.from("drawing_coordinations").insert(coordRows);
  }
}

export const initDesignFlow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      tenderId: z.string().uuid().optional().nullable(),
      projectId: z.string().uuid().optional().nullable(),
      flowName: z.string().max(200).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { tenderId, projectId } = data;
    if (!tenderId && !projectId) {
      throw new Error("Either tenderId or projectId is required");
    }

    // 1. Check if already exists for project
    if (projectId) {
      const { data: existingProj } = await db
        .from("design_flows")
        .select("*")
        .eq("project_id", projectId)
        .maybeSingle();
      if (existingProj) {
        await seedFlowChildren(db, existingProj.id);
        return { flow: existingProj, promotedFromTender: false };
      }

      // Check if project came from a tender that already has a design flow
      const { data: proj } = await db
        .from("projects")
        .select("id, name, tender_id, company_id")
        .eq("id", projectId)
        .single();

      const linkedTenderId = tenderId ?? proj?.tender_id ?? null;
      if (linkedTenderId) {
        const { data: tenderFlow } = await db
          .from("design_flows")
          .select("*")
          .eq("tender_id", linkedTenderId)
          .is("project_id", null)
          .maybeSingle();

        if (tenderFlow) {
          const { data: updated, error: upErr } = await db
            .from("design_flows")
            .update({
              project_id: projectId,
              flow_name: data.flowName ?? proj?.name ?? tenderFlow.flow_name,
            })
            .eq("id", tenderFlow.id)
            .select("*")
            .single();
          if (upErr) throw new Error(upErr.message);
          await seedFlowChildren(db, updated.id);
          return { flow: updated, promotedFromTender: true };
        }
      }

      const { data: created, error } = await db
        .from("design_flows")
        .insert({
          project_id: projectId,
          tender_id: linkedTenderId,
          company_id: proj?.company_id ?? null,
          flow_name: data.flowName ?? proj?.name ?? "Fire Design Flow",
          current_stage: "A",
          overall_status: "in_progress",
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      await seedFlowChildren(db, created.id, "A");
      return { flow: created, promotedFromTender: false };
    }

    // 2. Tender-only design flow
    const { data: existingTender } = await db
      .from("design_flows")
      .select("*")
      .eq("tender_id", tenderId)
      .maybeSingle();
    if (existingTender) {
      await seedFlowChildren(db, existingTender.id);
      return { flow: existingTender, promotedFromTender: false };
    }

    const { data: tender } = await db
      .from("tenders")
      .select("id, title, company_id")
      .eq("id", tenderId)
      .single();

    const { data: created, error } = await db
      .from("design_flows")
      .insert({
        tender_id: tenderId,
        company_id: tender?.company_id ?? null,
        flow_name: data.flowName ?? tender?.title ?? "Tender Fire Design",
        current_stage: "A",
        overall_status: "in_progress",
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    await seedFlowChildren(db, created.id, "A");
    return { flow: created, promotedFromTender: false };
  });

export const transitionDesignStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      flowId: z.string().uuid(),
      stageCode: z.enum(STAGE_CODES),
      status: z.enum(STAGE_STATUSES),
      notes: z.string().max(4000).optional().nullable(),
      targetDate: z.string().optional().nullable(),
      assignedTo: z.string().uuid().optional().nullable(),
      data: z.record(z.string(), z.unknown()).optional(),
      attachments: z.array(z.string()).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const isDone = data.status === "completed" || data.status === "approved";

    const patch: Record<string, unknown> = {
      status: data.status,
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.targetDate !== undefined ? { target_date: data.targetDate || null } : {}),
      ...(data.assignedTo !== undefined ? { assigned_to: data.assignedTo || null } : {}),
      ...(data.data !== undefined ? { data: data.data } : {}),
      ...(data.attachments !== undefined ? { attachments: data.attachments } : {}),
      completed_at: isDone ? new Date().toISOString() : null,
      completed_by: isDone ? context.userId : null,
    };

    const { error: stErr } = await db
      .from("design_flow_stages")
      .update(patch)
      .eq("design_flow_id", data.flowId)
      .eq("stage_code", data.stageCode);
    if (stErr) throw new Error(stErr.message);

    // Handle statutory loops & next-stage progression
    let nextStage: DesignStageCode | null = null;
    let nextOverall: string | null = null;

    if (data.stageCode === "F" && data.status === "submitted") {
      await db
        .from("design_flow_stages")
        .update({ status: "in_progress" })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "G");
      nextStage = "G";
      nextOverall = "awaiting_fspa";
    } else if (data.stageCode === "G" && data.status === "observations") {
      await db
        .from("design_flow_stages")
        .update({ status: "in_progress" })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "H");
      nextStage = "H";
      nextOverall = "awaiting_fspa";
    } else if (data.stageCode === "G" && isDone) {
      await db
        .from("design_flow_stages")
        .update({
          status: "approved",
          completed_at: new Date().toISOString(),
          completed_by: context.userId,
        })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "I");
      await db
        .from("design_flow_stages")
        .update({ status: "na" })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "H")
        .eq("status", "pending");
      nextStage = "K";
      nextOverall = "fspa_approved";
    } else if (data.stageCode === "H" && isDone) {
      // Loop back to F (FSPA Application resubmission)
      await db
        .from("design_flow_stages")
        .update({ status: "in_progress", completed_at: null })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "F");
      await db
        .from("design_flow_stages")
        .update({ status: "pending", completed_at: null })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "G");
      nextStage = "F";
      nextOverall = "awaiting_fspa";
    } else if (data.stageCode === "I" && isDone) {
      nextStage = "K";
      nextOverall = "fspa_approved";
    } else if (data.stageCode === "O" && data.status === "observations") {
      await db
        .from("design_flow_stages")
        .update({ status: "in_progress" })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "P");
      nextStage = "P";
      nextOverall = "awaiting_fsca";
    } else if (data.stageCode === "P" && isDone) {
      // Loop back to N (Inspection) / O (Submission)
      await db
        .from("design_flow_stages")
        .update({ status: "in_progress", completed_at: null })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "N");
      await db
        .from("design_flow_stages")
        .update({ status: "pending", completed_at: null })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "O");
      nextStage = "N";
      nextOverall = "awaiting_fsca";
    } else if (data.stageCode === "Q" && isDone) {
      await db
        .from("design_flow_stages")
        .update({ status: "na" })
        .eq("design_flow_id", data.flowId)
        .eq("stage_code", "P")
        .eq("status", "pending");
      nextStage = "R";
      nextOverall = "fsca_approved";
    } else if (data.stageCode === "R" && isDone) {
      nextStage = "R";
      nextOverall = "completed";
    }

    // Recompute current_stage from stages if not overridden by loop
    const { data: allStages } = await db
      .from("design_flow_stages")
      .select("stage_code, sort_order, status")
      .eq("design_flow_id", data.flowId)
      .order("sort_order");

    if (!nextStage && Array.isArray(allStages)) {
      const idx = allStages.findIndex((s: any) => s.stage_code === data.stageCode);
      if (isDone && idx >= 0 && idx + 1 < allStages.length) {
        const following = allStages[idx + 1];
        if (following.status === "pending") {
          await db
            .from("design_flow_stages")
            .update({ status: "in_progress" })
            .eq("design_flow_id", data.flowId)
            .eq("stage_code", following.stage_code);
        }
        nextStage = following.stage_code;
      } else {
        const active = allStages.find(
          (s: any) => !["completed", "approved", "na"].includes(s.status),
        );
        nextStage = (active?.stage_code ?? "R") as DesignStageCode;
      }
    }

    if (!nextOverall && Array.isArray(allStages)) {
      const byCode = Object.fromEntries(allStages.map((s: any) => [s.stage_code, s.status]));
      if (byCode.R === "completed" || byCode.R === "approved") nextOverall = "completed";
      else if (byCode.Q === "completed" || byCode.Q === "approved") nextOverall = "fsca_approved";
      else if (["in_progress", "submitted", "observations"].includes(byCode.M) || ["in_progress", "observations"].includes(byCode.N) || ["in_progress", "submitted", "observations"].includes(byCode.O)) {
        nextOverall = "awaiting_fsca";
      } else if (byCode.I === "completed" || byCode.I === "approved") nextOverall = "fspa_approved";
      else if (["in_progress", "submitted", "observations"].includes(byCode.F) || ["in_progress", "observations"].includes(byCode.G) || byCode.H === "in_progress") {
        nextOverall = "awaiting_fspa";
      } else {
        nextOverall = "in_progress";
      }
    }

    const { data: updatedFlow, error: fErr } = await db
      .from("design_flows")
      .update({
        current_stage: nextStage ?? data.stageCode,
        overall_status: nextOverall ?? "in_progress",
      })
      .eq("id", data.flowId)
      .select("*")
      .single();
    if (fErr) throw new Error(fErr.message);

    return { flow: updatedFlow };
  });

export const syncFscaComplianceAndHandover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      flowId: z.string().uuid(),
      projectId: z.string().uuid().optional().nullable(),
      kind: z.enum(["fsca_renewal", "as_built_handover"]),
      approvalNo: z.string().optional().nullable(),
      validUntil: z.string().optional().nullable(),
      remarks: z.string().optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { data: flow } = await db
      .from("design_flows")
      .select("id, flow_name, company_id, project_id")
      .eq("id", data.flowId)
      .single();

    const pid = data.projectId ?? flow?.project_id ?? null;

    if (data.kind === "fsca_renewal" && data.validUntil) {
      const { error } = await db.from("compliance_events").insert({
        company_id: flow?.company_id ?? null,
        category: "OTHER",
        title: `Fire NOC (FSCA) Renewal — ${flow?.flow_name ?? "Project"}`,
        description: `FSCA Approval #${data.approvalNo ?? "—"} renewal due date`,
        due_date: data.validUntil,
        status: "pending",
        reference_no: data.approvalNo ?? null,
        recurrence: "annual",
      });
      if (error) throw new Error(error.message);
      return { synced: "compliance_events" };
    }

    if (data.kind === "as_built_handover" && pid) {
      const itemTitle = "As-Built Fire Safety Drawings & FSCA Approval NOC";
      const { data: existing } = await db
        .from("project_handover")
        .select("id")
        .eq("project_id", pid)
        .eq("item", itemTitle)
        .maybeSingle();

      const today = new Date().toISOString().slice(0, 10);
      if (existing) {
        const { error } = await db
          .from("project_handover")
          .update({
            status: "completed",
            completed_on: today,
            remarks: data.remarks ?? "Synced from Design Flow Stage R",
          })
          .eq("id", existing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await db.from("project_handover").insert({
          project_id: pid,
          item: itemTitle,
          category: "drawings",
          status: "completed",
          completed_on: today,
          remarks: data.remarks ?? "Synced from Design Flow Stage R",
        });
        if (error) throw new Error(error.message);
      }
      return { synced: "project_handover" };
    }

    return { synced: null };
  });
