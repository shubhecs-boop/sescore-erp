// Lightweight, client-only trace of the sign-in / role-resolution flow.
// Every step of the login connector flow (throttle check, credential exchange,
// OAuth handoff, profile + role load, route guard decision) appends an entry
// here so admins can see exactly where a demo login succeeds or fails.
// Stored in sessionStorage so it survives redirects but never leaks between
// browser sessions. Never store passwords or tokens.

export type AuthDebugLevel = "info" | "success" | "warn" | "error";

export interface AuthDebugEntry {
  ts: string;
  step: string;
  level: AuthDebugLevel;
  detail?: Record<string, unknown>;
}

const KEY = "ses-erp.auth-debug.v1";
const MAX = 120;
const listeners = new Set<(entries: AuthDebugEntry[]) => void>();

function read(): AuthDebugEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuthDebugEntry[]) : [];
  } catch {
    return [];
  }
}

function write(entries: AuthDebugEntry[]) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX)));
  } catch {
    /* quota — ignore */
  }
  listeners.forEach((fn) => fn(entries.slice(-MAX)));
}

/** Mask an email so the log stays shareable: demo.hr@x.test -> d***r@x.test */
export function maskEmail(email?: string | null): string {
  if (!email) return "—";
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const head = local.slice(0, 1);
  const tail = local.length > 1 ? local.slice(-1) : "";
  return `${head}***${tail}@${domain}`;
}

export function authDebug(step: string, level: AuthDebugLevel = "info", detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const entry: AuthDebugEntry = { ts: new Date().toISOString(), step, level, detail };
  write([...read(), entry]);
  if (import.meta.env.DEV || sessionStorage.getItem("ses-erp.auth-debug.verbose") === "1") {
    const tag = `[auth] ${step}`;
    if (level === "error") console.error(tag, detail ?? "");
    else if (level === "warn") console.warn(tag, detail ?? "");
    else console.info(tag, detail ?? "");
  }
}

export function getAuthDebug(): AuthDebugEntry[] {
  return read();
}

export function clearAuthDebug() {
  if (typeof window === "undefined") return;
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((fn) => fn([]));
}

export function subscribeAuthDebug(fn: (entries: AuthDebugEntry[]) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Enable/disable console mirroring of the trace in production previews. */
export function setAuthDebugVerbose(on: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (on) sessionStorage.setItem("ses-erp.auth-debug.verbose", "1");
    else sessionStorage.removeItem("ses-erp.auth-debug.verbose");
  } catch { /* ignore */ }
}

export function isAuthDebugVerbose(): boolean {
  if (typeof window === "undefined") return false;
  try { return sessionStorage.getItem("ses-erp.auth-debug.verbose") === "1"; } catch { return false; }
}
