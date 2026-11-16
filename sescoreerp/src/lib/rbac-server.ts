import type { AppRole } from "@/hooks/use-auth";

/**
 * Assert that the authenticated caller has at least one of the given roles.
 * Calls the SECURITY DEFINER `public.has_any_role(uid, roles[])` RPC.
 *
 * Use INSIDE server-fn handlers, AFTER `requireSupabaseAuth` middleware:
 *   .handler(async ({ context }) => {
 *     await assertAnyRole(context.supabase, context.userId, ["super_admin","admin"]);
 *     ...
 *   })
 */
export async function assertAnyRole(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  roles: AppRole[],
): Promise<void> {
  const { data, error } = await supabase.rpc("has_any_role", {
    _user_id: userId,
    _roles: roles,
  });
  if (error) throw new Error(`Permission check failed: ${error.message}`);
  if (!data) {
    throw new Response(`Forbidden: requires one of [${roles.join(", ")}]`, { status: 403 });
  }
}

/**
 * Assert that the signed-in user is allowed to perform a named action.
 * Delegates to the `public.assert_action(_action)` SECURITY DEFINER fn,
 * which is the single source of truth for action→roles + per-role overrides.
 *
 * Use AFTER `requireSupabaseAuth`:
 *   await assertAction(context.supabase, "po.approve");
 */
export async function assertAction(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  action: string,
): Promise<void> {
  const { error } = await supabase.rpc("assert_action", { _action: action });
  if (error) {
    // Postgres permission errors come back as 42501 / "Forbidden: ..." — surface as 403.
    const msg = error.message ?? "Forbidden";
    throw new Response(msg, { status: msg.toLowerCase().includes("forbidden") ? 403 : 500 });
  }
}

/**
 * Write an application-level audit row (login, export, AI call, impersonation, etc.).
 * Triggers handle table mutations automatically — only call this for actions that
 * have no underlying row write.
 */
export async function logAppAction(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  args: {
    action: string;
    entityType?: string | null;
    entityId?: string | null;
    details?: Record<string, unknown> | null;
    ip?: string | null;
    userAgent?: string | null;
  },
): Promise<void> {
  const { error } = await supabase.rpc("log_app_action", {
    _action: args.action,
    _entity_type: args.entityType ?? null,
    _entity_id: args.entityId ?? null,
    _details: args.details ?? null,
    _ip: args.ip ?? null,
    _ua: args.userAgent ?? null,
  });
  // Audit failures must never break the request — log only.
  if (error) console.error("[audit] log_app_action failed:", error.message);
}
