// Route guard used by `_authenticated` beforeLoad. Validates the Supabase
// session and checks the requested pathname against the central RBAC matrix
// (ROUTE_ROLES). Redirects to /login when unauthenticated and to /403 when
// the signed-in user lacks the required role.

import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ROUTE_ROLES, type GatedRoute } from "@/lib/rbac-matrix";
import { readRoleCache, writeRoleCache } from "@/lib/role-cache";
import type { AppRole } from "@/hooks/use-auth";
import { authDebug } from "@/lib/auth-debug";

const ALWAYS_ALLOW: AppRole[] = ["super_admin", "admin"];

/** Pick the most specific ROUTE_ROLES entry that matches the pathname. */
export function matchRouteRoles(pathname: string): readonly AppRole[] | null {
  const keys = Object.keys(ROUTE_ROLES) as GatedRoute[];
  // Exact match wins
  if ((ROUTE_ROLES as Record<string, readonly AppRole[]>)[pathname]) {
    return ROUTE_ROLES[pathname as GatedRoute];
  }
  // Otherwise longest-prefix match (e.g. /admin/users/123 falls under /admin/users)
  let best: GatedRoute | null = null;
  for (const k of keys) {
    if (pathname === k || pathname.startsWith(k + "/")) {
      if (!best || k.length > best.length) best = k;
    }
  }
  return best ? ROUTE_ROLES[best] : null;
}

async function fetchRoles(userId: string): Promise<AppRole[]> {
  const cached = readRoleCache(userId);
  if (cached) return cached;
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const roles = ((data as { role: AppRole }[] | null) ?? []).map((r) => r.role);
  writeRoleCache(userId, roles);
  return roles;
}

/**
 * Validate auth + RBAC for the requested location. Throw a redirect on failure.
 * Intended for use inside `_authenticated` `beforeLoad`.
 */
export async function requireAuthAndRoles(pathname: string, href: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) {
    authDebug("guard: no session — redirecting to /login", "warn", { pathname });
    throw redirect({ to: "/login", search: { redirect: href } as any });
  }

  const required = matchRouteRoles(pathname);
  // No entry in ROUTE_ROLES, or an empty array → open to any signed-in user.
  // Admin-only surfaces are gated by the /admin prefix rule below.
  const roles = await fetchRoles(session.user.id);
  const overrides = await fetchRouteOverrides(session.user.id, pathname);
  const isAdmin = roles.some((r) => ALWAYS_ALLOW.includes(r));

  const deny = (reason: DenyReason) => {
    authDebug("guard: access denied", "warn", { pathname, reason, roles, required: required ?? [] });
    return redirect({
      to: "/403",
      search: {
        from: pathname,
        required: (required ?? []).join(","),
        reason,
        held: roles.join(","),
      } as any,
    });
  };

  if (roles.length === 0) throw deny("no_roles");
  if (overrides.deny) throw deny("override_deny");
  if (overrides.allow) { authDebug("guard: allowed by per-user override", "success", { pathname }); return; }
  if (isAdmin) { authDebug("guard: allowed (admin)", "success", { pathname }); return; }

  // Admin console: only listed roles (when specified) or admins.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!required || required.length === 0) throw deny("admin_only");
    if (!(required as readonly AppRole[]).some((r) => roles.includes(r))) throw deny("role_missing");
    authDebug("guard: allowed (admin console role)", "success", { pathname, roles });
    return;
  }

  if (!required || required.length === 0) {
    authDebug("guard: allowed (open to signed-in users)", "success", { pathname });
    return;
  }
  const allowed = (required as readonly AppRole[]).some((r) => roles.includes(r));
  if (!allowed) throw deny("role_missing");
  authDebug("guard: allowed (role match)", "success", { pathname, roles });
}

export type DenyReason = "no_roles" | "override_deny" | "admin_only" | "role_missing";


/** Look up per-user route overrides for the requested path (longest-prefix match). */
async function fetchRouteOverrides(userId: string, pathname: string): Promise<{ allow: boolean; deny: boolean }> {
  const { data } = await (supabase as any)
    .from("user_route_overrides")
    .select("route_key,allowed")
    .eq("user_id", userId);
  const rows = (data as { route_key: string; allowed: boolean }[] | null) ?? [];
  let best: { route_key: string; allowed: boolean } | null = null;
  for (const r of rows) {
    if (pathname === r.route_key || pathname.startsWith(r.route_key + "/")) {
      if (!best || r.route_key.length > best.route_key.length) best = r;
    }
  }
  if (!best) return { allow: false, deny: false };
  return { allow: best.allowed === true, deny: best.allowed === false };
}
