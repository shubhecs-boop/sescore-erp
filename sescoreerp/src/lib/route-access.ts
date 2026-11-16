// Shared helper: decide if a user can access a given path, honoring role
// defaults from ROUTE_ROLES plus per-user overrides (longest-prefix match).
import type { AppRole } from "@/hooks/use-auth";
import { ROUTE_ROLES, type GatedRoute } from "@/lib/rbac-matrix";

const ALWAYS_ALLOW: AppRole[] = ["super_admin", "admin"];

export function matchOverride(
  pathname: string,
  overrides: { route_key: string; allowed: boolean }[],
): { allow: boolean; deny: boolean } {
  let best: { route_key: string; allowed: boolean } | null = null;
  for (const r of overrides) {
    if (pathname === r.route_key || pathname.startsWith(r.route_key + "/")) {
      if (!best || r.route_key.length > best.route_key.length) best = r;
    }
  }
  if (!best) return { allow: false, deny: false };
  return { allow: best.allowed === true, deny: best.allowed === false };
}

export function matchRouteRolesFor(pathname: string): readonly AppRole[] | null {
  const keys = Object.keys(ROUTE_ROLES) as GatedRoute[];
  if ((ROUTE_ROLES as Record<string, readonly AppRole[]>)[pathname]) {
    return ROUTE_ROLES[pathname as GatedRoute];
  }
  let best: GatedRoute | null = null;
  for (const k of keys) {
    if (pathname === k || pathname.startsWith(k + "/")) {
      if (!best || k.length > best.length) best = k;
    }
  }
  return best ? ROUTE_ROLES[best] : null;
}

export function canAccess(
  pathname: string,
  roles: AppRole[],
  overrides: { route_key: string; allowed: boolean }[],
): boolean {
  if (roles.some((r) => ALWAYS_ALLOW.includes(r))) return true;
  const ov = matchOverride(pathname, overrides);
  if (ov.deny) return false;
  if (ov.allow) return true;
  const required = matchRouteRolesFor(pathname);
  if (!required || required.length === 0) return true;
  return roles.some((r) => (required as readonly AppRole[]).includes(r));
}
