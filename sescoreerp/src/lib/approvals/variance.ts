import { supabase } from "@/integrations/supabase/client";

export const VARIANCE_ENTITY = "vendor_invoice_variance" as const;
export const VARIANCE_TOLERANCE_INR = 1; // |Invoice − PO| ≤ ₹1 = no variance

export type VarianceStatus = "pending" | "approved" | "rejected" | "changes_requested";
export type VarianceAction = "submitted" | "approved" | "rejected" | "changes_requested" | "resubmitted";

export interface ApprovalRequestRow {
  id: string;
  workflow_id: string;
  entity_type: string;
  entity_id: string;
  amount: number | null;
  current_step: number | null;
  status: VarianceStatus | string;
  raised_by: string | null;
  raised_at: string | null;
  completed_at: string | null;
}

export interface ApprovalActionRow {
  id: string;
  request_id: string;
  step_no: number;
  acted_by: string | null;
  action: string;
  comment: string | null;
  acted_at: string | null;
}

export async function getVarianceWorkflowId(): Promise<string | null> {
  const { data, error } = await supabase
    .from("approval_workflows")
    .select("id")
    .eq("entity_type", VARIANCE_ENTITY)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export async function getRequestForInvoice(invoiceId: string): Promise<ApprovalRequestRow | null> {
  const { data, error } = await supabase
    .from("approval_requests")
    .select("*")
    .eq("entity_type", VARIANCE_ENTITY)
    .eq("entity_id", invoiceId)
    .order("raised_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as ApprovalRequestRow | null) ?? null;
}

export async function getActions(requestId: string): Promise<ApprovalActionRow[]> {
  const { data, error } = await supabase
    .from("approval_actions")
    .select("*")
    .eq("request_id", requestId)
    .order("acted_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ApprovalActionRow[];
}

export async function listPendingRequests(): Promise<ApprovalRequestRow[]> {
  const { data, error } = await supabase
    .from("approval_requests")
    .select("*")
    .eq("entity_type", VARIANCE_ENTITY)
    .order("raised_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ApprovalRequestRow[];
}

export async function submitForReview(args: {
  invoiceId: string;
  variance: number;
  comment?: string;
  userId: string;
}): Promise<ApprovalRequestRow> {
  const workflowId = await getVarianceWorkflowId();
  if (!workflowId) throw new Error("Variance workflow not configured");

  const existing = await getRequestForInvoice(args.invoiceId);

  if (existing && (existing.status === "rejected" || existing.status === "changes_requested")) {
    // Reopen and add resubmitted action
    const { data, error } = await supabase
      .from("approval_requests")
      .update({ status: "pending", completed_at: null, amount: Math.abs(args.variance) })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw error;
    await supabase.from("approval_actions").insert({
      request_id: existing.id, step_no: 1, action: "resubmitted",
      comment: args.comment ?? null, acted_by: args.userId,
    });
    return data as ApprovalRequestRow;
  }

  if (existing && existing.status === "pending") return existing;

  const { data, error } = await supabase
    .from("approval_requests")
    .insert({
      workflow_id: workflowId,
      entity_type: VARIANCE_ENTITY,
      entity_id: args.invoiceId,
      amount: Math.abs(args.variance),
      current_step: 1,
      status: "pending",
      raised_by: args.userId,
    })
    .select("*")
    .single();
  if (error) throw error;
  await supabase.from("approval_actions").insert({
    request_id: data.id, step_no: 1, action: "submitted",
    comment: args.comment ?? null, acted_by: args.userId,
  });
  return data as ApprovalRequestRow;
}

export async function decide(args: {
  requestId: string;
  invoiceId: string;
  decision: "approved" | "rejected" | "changes_requested";
  comment: string;
  userId: string;
}): Promise<void> {
  const completed = args.decision !== "changes_requested";
  const { error: updErr } = await supabase
    .from("approval_requests")
    .update({
      status: args.decision,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq("id", args.requestId);
  if (updErr) throw updErr;

  await supabase.from("approval_actions").insert({
    request_id: args.requestId, step_no: 1, action: args.decision,
    comment: args.comment || null, acted_by: args.userId,
  });

  if (args.decision === "approved") {
    // Mark invoice as matched (variance accepted)
    await supabase
      .from("vendor_invoices")
      .update({ match_status: "matched" })
      .eq("id", args.invoiceId);
  }
}

export const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending:            { label: "Pending review",   cls: "bg-amber-500 text-white" },
  approved:           { label: "Approved",         cls: "bg-emerald-600 text-white" },
  rejected:           { label: "Rejected",         cls: "bg-destructive text-destructive-foreground" },
  changes_requested:  { label: "Changes requested", cls: "bg-orange-500 text-white" },
};
