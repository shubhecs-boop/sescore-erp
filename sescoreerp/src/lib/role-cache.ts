// Lightweight cache of the signed-in user's roles, written by AuthProvider
// and read by the router beforeLoad guard. Lets the guard run synchronously
// on most navigations instead of round-tripping to Supabase.

import type { AppRole } from "@/hooks/use-auth";

const KEY = "ses-erp.role-cache.v1";
const TTL_MS = 5 * 60 * 1000;

export interface CachedRoles {
  userId: string;
  roles: AppRole[];
  ts: number;
}

export function writeRoleCache(userId: string, roles: AppRole[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, roles, ts: Date.now() } as CachedRoles));
  } catch { /* ignore */ }
}

export function readRoleCache(userId: string): AppRole[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRoles;
    if (parsed.userId !== userId) return null;
    if (Date.now() - parsed.ts > TTL_MS) return null;
    return parsed.roles ?? [];
  } catch { return null; }
}

export function clearRoleCache() {
  if (typeof window === "undefined") return;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
