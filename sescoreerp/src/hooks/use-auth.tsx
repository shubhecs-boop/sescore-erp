import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { writeRoleCache, clearRoleCache } from "@/lib/role-cache";
import { authDebug, maskEmail } from "@/lib/auth-debug";

export type AppRole =
  | "super_admin" | "admin" | "director" | "tender_manager"
  | "project_manager" | "purchase_manager" | "accounts" | "hr"
  | "store_keeper" | "site_engineer" | "employee" | "vendor" | "client";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  designation: string | null;
  department: string | null;
  employee_code: string | null;
}

interface AuthCtx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  roles: AppRole[];
  permissionOverrides: { role: AppRole; action: string; allowed: boolean }[];
  routeOverrides: { route_key: string; allowed: boolean }[];
  loading: boolean;
  hasRole: (r: AppRole | AppRole[]) => boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [permissionOverrides, setPermissionOverrides] = useState<{ role: AppRole; action: string; allowed: boolean }[]>([]);
  const [routeOverrides, setRouteOverrides] = useState<{ route_key: string; allowed: boolean }[]>([]);
  const [loading, setLoading] = useState(true);

  const loadProfileAndRoles = async (userId: string) => {
    const [{ data: prof }, { data: rs }, { data: ov }, { data: ro }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("role_permission_overrides").select("role,action,allowed"),
      (supabase as any).from("user_route_overrides").select("route_key,allowed").eq("user_id", userId),
    ]);
    authDebug("profile + roles fetched", prof ? "info" : "warn", {
      hasProfile: !!prof,
      roleRows: (rs as unknown[] | null)?.length ?? 0,
      permissionOverrides: (ov as unknown[] | null)?.length ?? 0,
      routeOverrides: (ro as unknown[] | null)?.length ?? 0,
    });
    setProfile(prof as Profile | null);
    const userRoles = ((rs as { role: AppRole }[] | null) ?? []).map((r) => r.role);
    setRoles(userRoles);
    setPermissionOverrides((ov as any) ?? []);
    setRouteOverrides((ro as any) ?? []);
    if (userRoles.length === 0) authDebug("no roles assigned to this account", "error", { userId });
    else authDebug("roles resolved", "success", { roles: userRoles });
    writeRoleCache(userId, userRoles);
  };

  useEffect(() => {
    let mounted = true;
    // Safety: never let loading stay true forever (auth bootstrap should be fast)
    const safety = setTimeout(() => { if (mounted) setLoading(false); }, 4000);

    // Subscribe FIRST
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!mounted) return;
      authDebug(`auth event: ${_e}`, s?.user ? "info" : "warn", { email: maskEmail(s?.user?.email) });
      setSession(s);
      if (s?.user) {
        // Defer to avoid deadlock
        setTimeout(() => loadProfileAndRoles(s.user.id).finally(() => mounted && setLoading(false)), 0);
      } else {
        setProfile(null);
        setRoles([]);
        clearRoleCache();
        setLoading(false);
      }
    });
    // Then check existing session
    supabase.auth.getSession()
      .then(({ data: { session: s } }) => {
        if (!mounted) return;
        setSession(s);
        if (s?.user) loadProfileAndRoles(s.user.id).finally(() => mounted && setLoading(false));
        else setLoading(false);
      })
      .catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; clearTimeout(safety); sub.subscription.unsubscribe(); };
  }, []);

  const hasRole = (r: AppRole | AppRole[]) => {
    const arr = Array.isArray(r) ? r : [r];
    return arr.some((x) => roles.includes(x));
  };
  const isAdmin = hasRole(["super_admin", "admin"]);

  const signIn: AuthCtx["signIn"] = async (email, password) => {
    authDebug("password sign-in requested", "info", { email: maskEmail(email) });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) authDebug("password sign-in failed", "error", { email: maskEmail(email), message: error.message, status: error.status });
    else authDebug("password sign-in succeeded", "success", { email: maskEmail(email) });
    return { error: error?.message };
  };
  const signUp: AuthCtx["signUp"] = async (email, password, fullName) => {
    const redirect = typeof window !== "undefined" ? window.location.origin : undefined;
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { data: { full_name: fullName }, emailRedirectTo: redirect },
    });
    return { error: error?.message };
  };
  const signOut = async () => { await supabase.auth.signOut(); };
  const refresh = async () => { if (session?.user) await loadProfileAndRoles(session.user.id); };

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, profile, roles, permissionOverrides, routeOverrides, loading, hasRole, isAdmin, signIn, signUp, signOut, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used within AuthProvider");
  return v;
}
