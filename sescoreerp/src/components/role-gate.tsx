import type { ReactNode } from "react";
import { notFound } from "@tanstack/react-router";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { ROUTE_ROLES, ACTION_ROLES, type GatedRoute, type GatedAction } from "@/lib/rbac-matrix";
import { canAccess } from "@/lib/route-access";

const ALWAYS_ALLOW: AppRole[] = ["super_admin", "admin"];

/** Hook: can the current user perform this action? Honors per-role overrides from the DB. */
export function useCan(action: GatedAction): boolean {
  const { roles, permissionOverrides, hasRole } = useAuth();
  if (hasRole(ALWAYS_ALLOW)) return true;
  // Check overrides first, role-by-role
  const ovs = permissionOverrides.filter((o) => o.action === action && roles.includes(o.role));
  if (ovs.length > 0) {
    // If any of the user's roles has an explicit allow, grant; else if all explicit denies, block
    if (ovs.some((o) => o.allowed)) return true;
    // All matching overrides are denies — fall through to default minus those roles
    const defaultRoles = (ACTION_ROLES[action] as AppRole[]).filter((r) => !ovs.some((o) => o.role === r && !o.allowed));
    return defaultRoles.some((r) => roles.includes(r));
  }
  return hasRole(ACTION_ROLES[action] as AppRole[]);
}

/** Hook: can the current user open this gated route? */
export function useCanRoute(route: GatedRoute): boolean {
  const { roles, routeOverrides } = useAuth();
  return canAccess(route, roles, routeOverrides);
}



/** Render children only if the current user has the action permission. */
export function Can({ action, children, fallback = null }: { action: GatedAction; children: ReactNode; fallback?: ReactNode }) {
  return useCan(action) ? <>{children}</> : <>{fallback}</>;
}

/** Wrap a page with a route-level role gate. Hides (404) instead of showing an Access Denied panel. */
export function RoleGate({ route, children }: { route: GatedRoute; children: ReactNode }) {
  const { loading, session } = useAuth();
  const allowed = useCanRoute(route);
  if (loading) return null;
  if (!session) return null; // _authenticated layout will redirect
  if (allowed) return <>{children}</>;
  // Render nothing — the route guard in _authenticated/beforeLoad already throws notFound()
  // for denied pages, so this branch is only reached on client-side role flips.
  throw notFound();
}

/** HOF: wrap a page component with a route role gate. */
export function withRoleGate<P extends object>(route: GatedRoute, Component: (props: P) => ReactNode) {
  return function GatedComponent(props: P) {
    return <RoleGate route={route}><Component {...props} /></RoleGate>;
  };
}
