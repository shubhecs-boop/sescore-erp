import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

type Action = "submitted" | "approved" | "rejected" | "marked_paid" | "reopened" | "comment";

async function actorMeta(supabase: any, userId: string) {
  const [{ data: prof }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  return {
    name: prof?.full_name || prof?.email || "Unknown",
    role: (roles || []).map((r: any) => r.role).join(","),
  };
}

async function logAction(
  supabase: any,
  runId: string,
  actorId: string,
  action: Action,
  comment: string | null,
  prev: string,
  next: string,
  totals: any,
) {
  const meta = await actorMeta(supabase, actorId);
  const { error } = await supabase.from("payroll_approvals").insert({
    payroll_run_id: runId,
    action,
    actor_id: actorId,
    actor_name: meta.name,
    actor_role: meta.role,
    comment,
    previous_status: prev,
    new_status: next,
    snapshot_totals: totals,
  });
  if (error) throw new Error(error.message);
}

export const submitForApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), comment: z.string().optional() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run, error } = await supabase
      .from("payroll_runs").select("*").eq("id", data.runId).single();
    if (error || !run) throw new Error("Run not found");
    if (!["draft", "processing", "rejected"].includes(run.status)) {
      throw new Error(`Cannot submit a run in '${run.status}' state`);
    }

    const { error: upErr } = await supabase
      .from("payroll_runs")
      .update({
        status: "pending_approval",
        submitted_by: userId,
        submitted_at: new Date().toISOString(),
        rejected_by: null, rejected_at: null, rejection_reason: null,
      })
      .eq("id", data.runId);
    if (upErr) throw new Error(upErr.message);

    await logAction(supabase, data.runId, userId, "submitted", data.comment ?? null, run.status, "pending_approval",
      { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions });

    return { ok: true };
  });

export const approveRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), comment: z.string().min(1, "Approval comment required") }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run, error } = await supabase
      .from("payroll_runs").select("*").eq("id", data.runId).single();
    if (error || !run) throw new Error("Run not found");
    if (run.status !== "pending_approval") throw new Error("Only runs pending approval can be approved");
    // Maker-checker: same user cannot approve a run they submitted/processed
    if (run.submitted_by && run.submitted_by === userId) {
      throw new Error("Maker-checker violation: you submitted this run and cannot approve it");
    }
    if (run.processed_by && run.processed_by === userId && !run.submitted_by) {
      throw new Error("Maker-checker violation: you processed this run and cannot approve it");
    }

    const { error: upErr } = await supabase
      .from("payroll_runs")
      .update({
        status: "approved",
        approved_by: userId,
        approved_at: new Date().toISOString(),
        approval_comment: data.comment,
      })
      .eq("id", data.runId);
    if (upErr) throw new Error(upErr.message);

    await logAction(supabase, data.runId, userId, "approved", data.comment, "pending_approval", "approved",
      { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions });

    return { ok: true };
  });

export const rejectRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), reason: z.string().min(3, "Rejection reason required") }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run, error } = await supabase
      .from("payroll_runs").select("*").eq("id", data.runId).single();
    if (error || !run) throw new Error("Run not found");
    if (run.status !== "pending_approval") throw new Error("Only runs pending approval can be rejected");
    if (run.submitted_by && run.submitted_by === userId) {
      throw new Error("Maker-checker violation: you submitted this run and cannot reject it");
    }

    const { error: upErr } = await supabase
      .from("payroll_runs")
      .update({
        status: "rejected",
        rejected_by: userId,
        rejected_at: new Date().toISOString(),
        rejection_reason: data.reason,
      })
      .eq("id", data.runId);
    if (upErr) throw new Error(upErr.message);

    await logAction(supabase, data.runId, userId, "rejected", data.reason, "pending_approval", "rejected",
      { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions });

    return { ok: true };
  });

export const markRunPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), comment: z.string().optional() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run, error } = await supabase
      .from("payroll_runs").select("*").eq("id", data.runId).single();
    if (error || !run) throw new Error("Run not found");
    if (run.status !== "approved") throw new Error("Only approved runs can be marked as paid");

    const { error: upErr } = await supabase.from("payroll_runs").update({ status: "paid" }).eq("id", data.runId);
    if (upErr) throw new Error(upErr.message);

    await logAction(supabase, data.runId, userId, "marked_paid", data.comment ?? "Bank file released", "approved", "paid",
      { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions });
    return { ok: true };
  });

export const reopenRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), comment: z.string().min(3, "Reason required") }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run, error } = await supabase
      .from("payroll_runs").select("*").eq("id", data.runId).single();
    if (error || !run) throw new Error("Run not found");
    if (!["approved", "rejected"].includes(run.status)) throw new Error("Only approved/rejected runs can be reopened");

    const { error: upErr } = await supabase.from("payroll_runs").update({
      status: "draft",
      approved_by: null, approved_at: null, approval_comment: null,
      rejected_by: null, rejected_at: null, rejection_reason: null,
      submitted_by: null, submitted_at: null,
    }).eq("id", data.runId);
    if (upErr) throw new Error(upErr.message);

    await logAction(supabase, data.runId, userId, "reopened", data.comment, run.status, "draft",
      { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions });
    return { ok: true };
  });

export const addRunComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid(), comment: z.string().min(1) }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: run } = await supabase.from("payroll_runs").select("status").eq("id", data.runId).single();
    await logAction(supabase, data.runId, userId, "comment", data.comment, run?.status ?? "", run?.status ?? "", null);
    return { ok: true };
  });

export const listRunsWithApprovalState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("payroll_runs")
      .select("*")
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  });

export const getApprovalTrail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: trail, error } = await supabase
      .from("payroll_approvals")
      .select("*")
      .eq("payroll_run_id", data.runId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return trail || [];
  });

// ---------- Bulk actions ----------

async function bulkProcess(
  supabase: any,
  userId: string,
  runIds: string[],
  mode: "approve" | "reject",
  text: string,
) {
  const results: { runId: string; ok: boolean; error?: string }[] = [];
  // Fetch all targeted runs in one query
  const { data: runs, error: fetchErr } = await supabase
    .from("payroll_runs").select("*").in("id", runIds);
  if (fetchErr) throw new Error(fetchErr.message);
  const byId = new Map<string, any>((runs || []).map((r: any) => [r.id, r]));

  for (const id of runIds) {
    const run = byId.get(id);
    if (!run) { results.push({ runId: id, ok: false, error: "Run not found" }); continue; }
    if (run.status !== "pending_approval") {
      results.push({ runId: id, ok: false, error: `Skipped: status is ${run.status}` }); continue;
    }
    if (run.submitted_by && run.submitted_by === userId) {
      results.push({ runId: id, ok: false, error: "Maker-checker: you submitted this run" }); continue;
    }
    if (mode === "approve" && run.processed_by && run.processed_by === userId && !run.submitted_by) {
      results.push({ runId: id, ok: false, error: "Maker-checker: you processed this run" }); continue;
    }

    const update = mode === "approve"
      ? { status: "approved", approved_by: userId, approved_at: new Date().toISOString(), approval_comment: text }
      : { status: "rejected", rejected_by: userId, rejected_at: new Date().toISOString(), rejection_reason: text };

    const { error: upErr } = await supabase.from("payroll_runs").update(update).eq("id", id);
    if (upErr) { results.push({ runId: id, ok: false, error: upErr.message }); continue; }

    try {
      await logAction(
        supabase, id, userId,
        mode === "approve" ? "approved" : "rejected",
        text, "pending_approval",
        mode === "approve" ? "approved" : "rejected",
        { gross: run.total_gross, net: run.total_net, deductions: run.total_deductions },
      );
    } catch (e: any) {
      results.push({ runId: id, ok: false, error: `Status updated but audit failed: ${e.message}` });
      continue;
    }
    results.push({ runId: id, ok: true });
  }

  const succeeded = results.filter((r) => r.ok).length;
  return { succeeded, failed: results.length - succeeded, results };
}

export const bulkApproveRuns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runIds: z.array(z.string().uuid()).min(1, "Select at least one run").max(100),
      comment: z.string().trim().min(1, "Approval comment required").max(2000),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    return bulkProcess(context.supabase, context.userId, data.runIds, "approve", data.comment);
  });

export const bulkRejectRuns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runIds: z.array(z.string().uuid()).min(1, "Select at least one run").max(100),
      reason: z.string().trim().min(3, "Rejection reason required").max(2000),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    return bulkProcess(context.supabase, context.userId, data.runIds, "reject", data.reason);
  });
