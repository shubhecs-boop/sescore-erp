import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertTriangle, KeyRound, ShieldAlert, PlugZap, RefreshCw, Copy, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthDebug, clearAuthDebug, type AuthDebugEntry } from "@/lib/auth-debug";
import { toast } from "sonner";

type Reason = "sign_in_failed" | "connector_failed" | "no_roles" | "session_expired" | "unknown";

interface HelpSearch {
  reason?: Reason;
  message?: string;
  connector?: string;
  email?: string;
}

export const Route = createFileRoute("/login-help")({
  validateSearch: (s: Record<string, unknown>): HelpSearch => ({
    reason: (typeof s.reason === "string" ? s.reason : "unknown") as Reason,
    message: typeof s.message === "string" ? s.message : undefined,
    connector: typeof s.connector === "string" ? s.connector : undefined,
    email: typeof s.email === "string" ? s.email : undefined,
  }),
  component: LoginHelpPage,
  head: () => ({
    meta: [
      { title: "Sign-in help — SESCORE ERP" },
      { name: "description", content: "Find out why a sign-in or connector setup failed and how to fix it." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Sign-in help — SESCORE ERP" },
      { property: "og:description", content: "Diagnose sign-in, connector and role problems." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const COPY: Record<Reason, { title: string; body: string; fixes: string[]; icon: typeof KeyRound }> = {
  sign_in_failed: {
    title: "Your email or password wasn't accepted",
    body: "The account exists check failed at the credential step, so no session was created.",
    fixes: [
      "Re-type the password — demo passwords are case sensitive.",
      "Use the one-click demo buttons on the sign-in page to fill both fields automatically.",
      "If the account was just created, ask an admin to confirm it and assign a role.",
    ],
    icon: KeyRound,
  },
  connector_failed: {
    title: "The sign-in connector couldn't complete",
    body: "The external sign-in provider returned an error before a session was created.",
    fixes: [
      "Try again — provider pop-ups can be blocked by the browser.",
      "Make sure the provider is switched on in Admin → Integrations.",
      "Use email and password sign-in as a fallback.",
    ],
    icon: PlugZap,
  },
  no_roles: {
    title: "Your account has no role yet",
    body: "Sign-in worked, but the account has no role, so no module can be opened.",
    fixes: [
      "Ask an admin to assign a role in Admin → Users & Roles.",
      "Admins can re-seed the demo accounts from Admin → Permissions.",
    ],
    icon: ShieldAlert,
  },
  session_expired: {
    title: "Your session expired",
    body: "You were signed out because the session could not be refreshed.",
    fixes: ["Sign in again.", "If it keeps happening, allow cookies and site data for this site."],
    icon: RefreshCw,
  },
  unknown: {
    title: "Something blocked the sign-in",
    body: "We couldn't identify the exact step. The trace below shows how far the sign-in got.",
    fixes: ["Try signing in again.", "Share the trace below with your administrator."],
    icon: AlertTriangle,
  },
};

function LoginHelpPage() {
  const { reason = "unknown", message, connector, email } = Route.useSearch();
  const info = COPY[reason] ?? COPY.unknown;
  const Icon = info.icon;
  const [entries, setEntries] = useState<AuthDebugEntry[]>([]);

  useEffect(() => { setEntries(getAuthDebug()); }, []);

  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(entries, null, 2));
    toast.success("Sign-in trace copied");
  };

  return (
    <div className="min-h-screen bg-muted/20 p-6 grid place-items-center">
      <div className="w-full max-w-2xl space-y-4">
        <div className="rounded-2xl border bg-card p-8 space-y-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 shrink-0 rounded-full bg-amber-100 dark:bg-amber-950/40 grid place-items-center">
              <Icon className="h-6 w-6 text-amber-600" aria-hidden />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight">{info.title}</h1>
              <p className="text-sm text-muted-foreground">{info.body}</p>
            </div>
          </div>

          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="uppercase tracking-wider text-muted-foreground">Failing step</p>
              <p className="font-medium mt-0.5">{reason.replace(/_/g, " ")}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="uppercase tracking-wider text-muted-foreground">Connector</p>
              <p className="font-medium mt-0.5">{connector ?? "email + password"}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="uppercase tracking-wider text-muted-foreground">Account</p>
              <p className="font-medium mt-0.5 truncate">{email ?? "—"}</p>
            </div>
          </div>

          {message && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-3 text-xs font-mono text-rose-700 dark:text-rose-300">
              {message}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">What to try</p>
            <ul className="space-y-1.5 text-sm">
              {info.fixes.map((f) => (
                <li key={f} className="flex gap-2"><span className="text-primary">•</span><span>{f}</span></li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button asChild><Link to="/login">Back to sign in</Link></Button>
            <Button asChild variant="outline"><Link to="/"><Home className="h-4 w-4 mr-1" /> Home</Link></Button>
            <Button variant="ghost" onClick={copy} disabled={entries.length === 0}>
              <Copy className="h-4 w-4 mr-1" /> Copy trace
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border bg-card p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Sign-in trace ({entries.length})</p>
            <Button size="sm" variant="ghost" onClick={() => { clearAuthDebug(); setEntries([]); }}>Clear</Button>
          </div>
          {entries.length === 0 ? (
            <p className="text-xs text-muted-foreground">No steps recorded in this browser session yet.</p>
          ) : (
            <ol className="space-y-1.5 max-h-80 overflow-auto">
              {entries.map((e, i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  <Badge
                    variant="outline"
                    className={
                      e.level === "error" ? "border-rose-300 text-rose-600" :
                      e.level === "warn" ? "border-amber-300 text-amber-600" :
                      e.level === "success" ? "border-emerald-300 text-emerald-600" : ""
                    }
                  >
                    {e.level}
                  </Badge>
                  <span className="font-mono opacity-60">{new Date(e.ts).toLocaleTimeString()}</span>
                  <span className="flex-1">
                    {e.step}
                    {e.detail && <span className="block opacity-60 font-mono">{JSON.stringify(e.detail)}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
