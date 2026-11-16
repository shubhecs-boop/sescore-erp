import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { ROUTE_ROLES, ACTION_ROLES } from "@/lib/rbac-matrix";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  getAuthDebug, clearAuthDebug, subscribeAuthDebug, setAuthDebugVerbose,
  isAuthDebugVerbose, type AuthDebugEntry,
} from "@/lib/auth-debug";
import { Copy, ShieldCheck, UserCheck, Bug } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/access-debug")({
  component: withRoleGate("/admin/access-debug", AccessDebugPage),
});

const ADMIN_ROLES: AppRole[] = ["super_admin", "admin"];

const ROUTE_ENTRIES = Object.entries(ROUTE_ROLES) as [string, readonly AppRole[]][];
const ACTION_ENTRIES = Object.entries(ACTION_ROLES) as [string, readonly AppRole[]][];

function routesForRole(role: AppRole) {
  const isAdmin = ADMIN_ROLES.includes(role);
  const open: string[] = [];
  const byRole: string[] = [];
  const blocked: string[] = [];
  for (const [path, roles] of ROUTE_ENTRIES) {
    const adminArea = path === "/admin" || path.startsWith("/admin/");
    if (isAdmin) { byRole.push(path); continue; }
    if (roles.length === 0) {
      if (adminArea) blocked.push(path);
      else open.push(path);
      continue;
    }
    if (roles.includes(role)) byRole.push(path);
    else blocked.push(path);
  }
  return { open, byRole, blocked };
}

function actionsForRole(role: AppRole) {
  const allowed = ACTION_ENTRIES.filter(([, roles]) => roles.includes(role)).map(([a]) => a);
  const denied = ACTION_ENTRIES.filter(([, roles]) => !roles.includes(role)).map(([a]) => a);
  return { allowed, denied };
}

function AccessDebugPage() {
  const auth = useAuth();
  const [q, setQ] = useState("");
  const [entries, setEntries] = useState<AuthDebugEntry[]>([]);
  const [verbose, setVerbose] = useState(false);

  useEffect(() => {
    setEntries(getAuthDebug());
    setVerbose(isAuthDebugVerbose());
    return subscribeAuthDebug(setEntries);
  }, []);

  const rows = useMemo(
    () => DEMO_ACCOUNTS.map((a) => ({
      ...a,
      routes: routesForRole(a.role),
      actions: actionsForRole(a.role),
      isCurrent: auth.roles.includes(a.role),
    })),
    [auth.roles],
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) =>
      [r.label, r.role, r.email, r.department].some((v) => v.toLowerCase().includes(s)));
  }, [rows, q]);

  const copyTrace = async () => {
    await navigator.clipboard.writeText(JSON.stringify(entries, null, 2));
    toast.success("Login trace copied");
  };

  return (
    <div className="space-y-6 p-1">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Access & login debug</h1>
        <p className="text-sm text-muted-foreground">
          See what each demo role can open, which role is active right now, and how the last sign-in went.
        </p>
      </div>

      {/* Active session */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserCheck className="h-4 w-4" /> Currently signed in
          </CardTitle>
          <CardDescription>The session this browser is using right now.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-4 text-sm">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Name</p>
            <p className="font-medium">{auth.profile?.full_name ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</p>
            <p className="font-medium truncate">{auth.profile?.email ?? auth.user?.email ?? "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Active role(s)</p>
            <div className="flex flex-wrap gap-1 mt-0.5">
              {auth.roles.length === 0
                ? <span className="text-xs text-rose-600">none assigned</span>
                : auth.roles.map((r) => <Badge key={r} className="font-mono text-[10px]">{r}</Badge>)}
            </div>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Overrides</p>
            <p className="font-medium">
              {auth.routeOverrides.length} route · {auth.permissionOverrides.length} action
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Demo role permissions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4" /> Demo role permissions
          </CardTitle>
          <CardDescription>Pages and actions each demo login can reach.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search role, email…" className="max-w-xs" />
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Demo login</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Pages by role</TableHead>
                  <TableHead className="text-right">Open pages</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.email}>
                    <TableCell>
                      <p className="font-medium">{r.label}</p>
                      <p className="text-xs text-muted-foreground">{r.email}</p>
                    </TableCell>
                    <TableCell><Badge variant="outline" className="font-mono text-[10px]">{r.role}</Badge></TableCell>
                    <TableCell className="text-right">{r.routes.byRole.length}</TableCell>
                    <TableCell className="text-right">{r.routes.open.length}</TableCell>
                    <TableCell className="text-right">{r.actions.allowed.length}</TableCell>
                    <TableCell>
                      {r.isCurrent
                        ? <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30" variant="outline">Active now</Badge>
                        : <span className="text-xs text-muted-foreground">—</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Accordion type="multiple" className="w-full">
            {filtered.map((r) => (
              <AccordionItem key={r.email} value={r.email}>
                <AccordionTrigger className="text-sm">
                  {r.label} — detailed permissions
                </AccordionTrigger>
                <AccordionContent className="space-y-4">
                  <p className="text-xs text-muted-foreground">{r.description}</p>
                  <div>
                    <p className="text-xs font-semibold mb-1.5">Pages granted by role ({r.routes.byRole.length})</p>
                    <div className="flex flex-wrap gap-1">
                      {r.routes.byRole.map((p) => (
                        <Link key={p} to={p as never} className="rounded border px-1.5 py-0.5 text-[11px] font-mono hover:bg-muted">
                          {p}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold mb-1.5">Open to every signed-in user ({r.routes.open.length})</p>
                    <div className="flex flex-wrap gap-1">
                      {r.routes.open.map((p) => (
                        <span key={p} className="rounded border px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground">{p}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold mb-1.5">Actions allowed ({r.actions.allowed.length})</p>
                    <div className="flex flex-wrap gap-1">
                      {r.actions.allowed.length === 0
                        ? <span className="text-xs text-muted-foreground">none</span>
                        : r.actions.allowed.map((a) => (
                          <Badge key={a} variant="outline" className="font-mono text-[10px]">{a}</Badge>
                        ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold mb-1.5">Blocked pages ({r.routes.blocked.length})</p>
                    <div className="flex flex-wrap gap-1 max-h-32 overflow-auto">
                      {r.routes.blocked.map((p) => (
                        <span key={p} className="rounded border border-rose-200 px-1.5 py-0.5 text-[11px] font-mono text-rose-600">{p}</span>
                      ))}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>

      {/* Login trace */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bug className="h-4 w-4" /> Login trace ({entries.length})
          </CardTitle>
          <CardDescription>
            Every step of the sign-in flow recorded in this browser session — credential exchange, connector handoff,
            profile and role loading, and route guard decisions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch id="verbose" checked={verbose} onCheckedChange={(v) => { setVerbose(v); setAuthDebugVerbose(v); }} />
              <Label htmlFor="verbose" className="text-xs">Also print to browser console</Label>
            </div>
            <Button size="sm" variant="outline" onClick={copyTrace} disabled={entries.length === 0}>
              <Copy className="h-4 w-4 mr-1" /> Copy
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { clearAuthDebug(); setEntries([]); }}>Clear</Button>
          </div>
          {entries.length === 0 ? (
            <p className="text-xs text-muted-foreground">No steps recorded yet. Sign out and back in to capture a full trace.</p>
          ) : (
            <ol className="space-y-1.5 max-h-96 overflow-auto">
              {entries.map((e, i) => (
                <li key={i} className="flex items-start gap-2 text-xs border-b pb-1.5 last:border-0">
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
                  <span className="font-mono opacity-60 whitespace-nowrap">{new Date(e.ts).toLocaleTimeString()}</span>
                  <span className="flex-1">
                    {e.step}
                    {e.detail && <span className="block opacity-60 font-mono break-all">{JSON.stringify(e.detail)}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
