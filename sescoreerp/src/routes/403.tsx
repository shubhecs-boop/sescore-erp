import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert, ArrowLeft, Home, LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/use-auth";

type Reason = "no_roles" | "override_deny" | "admin_only" | "role_missing";

interface ForbiddenSearch {
  from?: string;
  required?: string;
  reason?: Reason;
  held?: string;
}

export const Route = createFileRoute("/403")({
  validateSearch: (search: Record<string, unknown>): ForbiddenSearch => ({
    from: typeof search.from === "string" ? search.from : undefined,
    required: typeof search.required === "string" ? search.required : undefined,
    reason: typeof search.reason === "string" ? (search.reason as Reason) : undefined,
    held: typeof search.held === "string" ? search.held : undefined,
  }),
  component: ForbiddenPage,
  head: () => ({
    meta: [
      { title: "Access denied — 403" },
      { name: "description", content: "You do not have permission to access this page." },
      { name: "robots", content: "noindex" },
    ],
  }),
});

const REASON_COPY: Record<Reason, { title: string; body: string }> = {
  no_roles: {
    title: "Your account has no role yet",
    body: "You are signed in, but no role has been assigned, so every module stays locked. An admin can assign one in Admin → Users & Roles.",
  },
  override_deny: {
    title: "This page was blocked for your account",
    body: "An admin has explicitly revoked your access to this page, which overrides your role.",
  },
  admin_only: {
    title: "Admin console page",
    body: "This page is limited to administrators.",
  },
  role_missing: {
    title: "Your role can't open this page",
    body: "Your current role isn't in the list allowed for this page.",
  },
};

function ForbiddenPage() {
  const { from, required, reason, held } = Route.useSearch();
  const auth = useAuth();
  const requiredRoles = (required ?? "").split(",").filter(Boolean);
  const heldRoles = (held ?? "").split(",").filter(Boolean);
  const yourRoles = heldRoles.length > 0 ? heldRoles : auth.roles;
  const copy = reason ? REASON_COPY[reason] : undefined;

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-muted/20">
      <div className="max-w-lg w-full rounded-2xl border bg-card p-10 text-center space-y-5 shadow-sm">
        <div className="mx-auto h-16 w-16 rounded-full bg-rose-100 dark:bg-rose-950/40 grid place-items-center">
          <ShieldAlert className="h-8 w-8 text-rose-600" aria-hidden />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{copy?.title ?? "403 — Access denied"}</h1>
          <p className="text-sm text-muted-foreground">
            {copy?.body ??
              "You don't have the role required to view this page. If you believe this is a mistake, please contact your administrator."}
          </p>
        </div>

        {from && (
          <div className="text-xs text-muted-foreground">
            <span className="opacity-70">Requested:</span>{" "}
            <code className="px-1.5 py-0.5 rounded bg-muted font-mono">{from}</code>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 text-left">
          <div className="rounded-lg border bg-muted/40 p-3 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Your role</div>
            <div className="flex flex-wrap gap-1.5">
              {yourRoles.length === 0
                ? <span className="text-xs text-rose-600">none assigned</span>
                : yourRoles.map((r) => <Badge key={r} className="font-mono text-xs">{r}</Badge>)}
            </div>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Required role</div>
            <div className="flex flex-wrap gap-1.5">
              {requiredRoles.length === 0
                ? <span className="text-xs text-muted-foreground">administrator</span>
                : requiredRoles.map((r) => <Badge key={r} variant="outline" className="font-mono text-xs">{r}</Badge>)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Button asChild variant="outline">
            <Link to="/dashboard"><Home className="h-4 w-4 mr-1" /> Dashboard</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/login-help" search={{ reason: reason === "no_roles" ? "no_roles" : "unknown" } as never}>
              <LifeBuoy className="h-4 w-4 mr-1" /> Sign-in help
            </Link>
          </Button>
          <Button variant="ghost" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Go back
          </Button>
        </div>
      </div>
    </div>
  );
}
