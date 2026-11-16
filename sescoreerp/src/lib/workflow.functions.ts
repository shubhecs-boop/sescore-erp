import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Start a workflow instance for an entity row using a registered definition code. */
export const startWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string; entityType: string; entityId: string; context?: Record<string, unknown> }) =>
    z
      .object({
        code: z.string().min(1).max(64),
        entityType: z.string().min(1).max(64),
        entityId: z.string().min(1).max(128),
        context: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: id, error } = await supabase.rpc("start_workflow", {
      _code: data.code,
      _entity_type: data.entityType,
      _entity_id: data.entityId,
      _context: (data.context ?? {}) as never,
    });
    if (error) throw new Error(error.message);
    return { instanceId: id as string };
  });

/** Approve / reject the current step of a workflow instance. */
export const advanceWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { instanceId: string; action: "approve" | "reject"; comment?: string }) =>
    z
      .object({
        instanceId: z.string().uuid(),
        action: z.enum(["approve", "reject"]),
        comment: z.string().max(2000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.rpc("advance_workflow", {
      _instance_id: data.instanceId,
      _action: data.action,
      _comment: data.comment ?? undefined,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** List pending workflow steps assigned to (or visible by) the caller. */
export const listMyWorkflowQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("workflow_instances")
      .select(
        "id, entity_type, entity_id, status, current_step, started_at, definition:workflow_definitions(code,name,steps)",
      )
      .eq("status", "pending")
      .order("started_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });
