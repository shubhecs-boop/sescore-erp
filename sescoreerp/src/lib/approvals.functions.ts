import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyRole } from "@/lib/rbac-server";

type Entity = "quote" | "contract";

const QUOTE_STEPS = [
  { no: 1, name: "Drafted", roles: ["super_admin", "admin", "tender_manager"] as const },
  { no: 2, name: "Reviewed", roles: ["super_admin", "admin", "tender_manager"] as const },
  { no: 3, name: "Approved", roles: ["super_admin", "admin"] as const },
];

const CONTRACT_STEPS = [
  { no: 1, name: "Drafted", roles: ["super_admin", "admin", "tender_manager"] as const },
  { no: 2, name: "Legal Review", roles: ["super_admin", "admin"] as const },
  { no: 3, name: "Approved", roles: ["super_admin", "admin"] as const },
  { no: 4, name: "Signed", roles: ["super_admin", "admin"] as const },
];

function stepsFor(entity: Entity) {
  return entity === "quote" ? QUOTE_STEPS : CONTRACT_STEPS;
}

function tableFor(entity: Entity) {
  return entity === "quote" ? "quotations" : "contracts";
}

async function logApproval(supabase: any, userId: string, p: {
  entity_type: Entity; entity_id: string; step_no: number; step_name: string;
  action: "signed" | "rejected" | "pending"; comment?: string | null;
}) {
  const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId).limit(1).maybeSingle();
  await supabase.from("procurement_approvals").insert({
    entity_type: p.entity_type,
    entity_id: p.entity_id,
    step_no: p.step_no,
    step_name: p.step_name,
    action: p.action,
    signature_status: p.action === "rejected" ? "rejected" : p.action === "pending" ? "pending" : "signed",
    actor_id: userId,
    actor_name: prof?.full_name ?? null,
    actor_role: roles?.role ?? null,
    comment: p.comment ?? null,
    signed_at: p.action === "pending" ? null : new Date().toISOString(),
  });
}

export const submitForReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { entity: Entity; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin", "admin", "tender_manager"]);
    const { error } = await supabase.from(tableFor(data.entity))
      .update({ approval_status: "pending_review" }).eq("id", data.id);
    if (error) throw new Error(error.message);
    await logApproval(supabase, userId, {
      entity_type: data.entity, entity_id: data.id,
      step_no: 1, step_name: "Drafted", action: "signed",
      comment: "Submitted for review",
    });
    return { ok: true };
  });

export const signApprovalStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    entity: Entity; id: string; step_no: number; step_name: string;
    action: "signed" | "rejected"; comment?: string | null;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const steps = stepsFor(data.entity);
    const step = steps.find((s) => s.no === data.step_no);
    if (!step) throw new Error("Unknown approval step");
    await assertAnyRole(supabase, userId, [...step.roles]);

    await logApproval(supabase, userId, {
      entity_type: data.entity, entity_id: data.id,
      step_no: data.step_no, step_name: data.step_name, action: data.action,
      comment: data.comment ?? null,
    });

    const table = tableFor(data.entity);
    if (data.action === "rejected") {
      await supabase.from(table).update({ approval_status: "rejected" }).eq("id", data.id);
    } else {
      const isFinal = data.step_no === steps[steps.length - 1].no;
      const isApprovalGate =
        (data.entity === "quote" && data.step_name === "Approved") ||
        (data.entity === "contract" && data.step_name === "Approved");
      if (isApprovalGate || isFinal) {
        const patch: Record<string, any> = { approval_status: "approved" };
        if (data.entity === "contract" && data.step_name === "Signed") {
          patch.signed_on = new Date().toISOString().slice(0, 10);
          patch.status = "active";
        }
        await (supabase.from(table) as any).update(patch).eq("id", data.id);
      }
    }
    return { ok: true };
  });
