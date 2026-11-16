import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { withRoleGate } from "@/components/role-gate";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ROUTE_ROLES, ACTION_ROLES } from "@/lib/rbac-matrix";
import { NAV, type NavItem } from "@/lib/nav-config";
import type { AppRole } from "@/hooks/use-auth";
import { Check, Minus, ShieldCheck, AlertTriangle, ShieldOff, Search, Download, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";

const ALL_ROLES: AppRole[] = [
  "super_admin", "admin", "director", "tender_manager", "project_manager",
  "purchase_manager", "accounts", "hr", "store_keeper", "site_engineer", "employee", "vendor",
];

// Heuristics — flag unmapped routes whose path contains any of these as "potentially sensitive".
const SENSITIVE_HINTS = [
  "admin", "payroll", "finance", "approval", "approve", "export", "bank",
  "gst", "form16", "permission", "role", "users", "audit", "ledger", "journal",
];

export const Route = createFileRoute("/_authenticated/admin/role-matrix")({
  component: withRoleGate("/admin/users", RoleMatrixPage),
});

// ---------- helpers ----------

function flattenNav(items: NavItem[], inheritedRoles: AppRole[] = []): { to: string; label: string; navRoles: AppRole[] }[] {
  const out: { to: string; label: string; navRoles: AppRole[] }[] = [];
  for (const it of items) {
    const roles = (it.roles?.length ? it.roles : inheritedRoles) as AppRole[];
    out.push({ to: it.to, label: it.label, navRoles: roles });
    if (it.children?.length) out.push(...flattenNav(it.children, roles));
  }
  return out;
}

function coverageRow(to: string, label: string, navRoles: AppRole[]) {
  const explicit = (ROUTE_ROLES as Record<string, readonly AppRole[]>)[to];
  const mapped = !!explicit;
  const effectiveRoles = (explicit ?? navRoles ?? []) as readonly AppRole[];
  const isOpenToAll = effectiveRoles.length === 0;
  const sensitive = isOpenToAll && SENSITIVE_HINTS.some((h) => to.toLowerCase().includes(h));
  return { to, label, mapped, navRoles, effectiveRoles, isOpenToAll, sensitive };
}

// ---------- table cells ----------

function Cell({ allowed }: { allowed: boolean }) {
  return allowed
    ? <Check className="h-4 w-4 text-emerald-600 mx-auto" />
    : <Minus className="h-4 w-4 text-muted-foreground/40 mx-auto" />;
}

function MatrixTable({ entries }: { entries: [string, readonly AppRole[]][] }) {
  if (!entries.length) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No matches.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="bg-muted/40 sticky top-0">
          <tr>
            <th className="text-left px-3 py-2 font-medium sticky left-0 bg-muted/40 min-w-[260px]">Path / Action</th>
            {ALL_ROLES.map((r) => (
              <th key={r} className="px-2 py-2 font-medium whitespace-nowrap">{r.replace("_", " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, roles]) => (
            <tr key={key} className="border-t hover:bg-muted/20">
              <td className="px-3 py-1.5 font-mono text-[11px] sticky left-0 bg-card">{key}</td>
              {ALL_ROLES.map((r) => (
                <td key={r} className="px-2 py-1.5 text-center"><Cell allowed={roles.includes(r)} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- page ----------

function RoleMatrixPage() {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"all" | "unmapped" | "sensitive" | "open">("all");

  const navRoutes = useMemo(() => {
    const map = new Map<string, { to: string; label: string; navRoles: AppRole[] }>();
    for (const group of NAV) {
      for (const r of flattenNav(group.items)) {
        if (!map.has(r.to)) map.set(r.to, r);
      }
    }
    return Array.from(map.values());
  }, []);

  const coverage = useMemo(() => navRoutes.map((r) => coverageRow(r.to, r.label, r.navRoles)), [navRoutes]);

  const stats = useMemo(() => ({
    total: coverage.length,
    mapped: coverage.filter((r) => r.mapped).length,
    navOnly: coverage.filter((r) => !r.mapped && r.navRoles.length > 0).length,
    open: coverage.filter((r) => r.isOpenToAll).length,
    sensitive: coverage.filter((r) => r.sensitive).length,
  }), [coverage]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return coverage.filter((r) => {
      if (scope === "unmapped" && r.mapped) return false;
      if (scope === "open" && !r.isOpenToAll) return false;
      if (scope === "sensitive" && !r.sensitive) return false;
      if (!needle) return true;
      return r.to.toLowerCase().includes(needle) || r.label.toLowerCase().includes(needle);
    });
  }, [coverage, q, scope]);

  const routeEntries = useMemo(() => {
    const all = Object.entries(ROUTE_ROLES) as [string, readonly AppRole[]][];
    if (!q.trim()) return all;
    const needle = q.toLowerCase();
    return all.filter(([k]) => k.toLowerCase().includes(needle));
  }, [q]);

  const actionEntries = useMemo(() => {
    const all = Object.entries(ACTION_ROLES) as [string, readonly AppRole[]][];
    if (!q.trim()) return all;
    const needle = q.toLowerCase();
    return all.filter(([k]) => k.toLowerCase().includes(needle));
  }, [q]);

  function exportCsv() {
    const header = ["path", "label", "mapped_in_rbac", "nav_roles", "effective_roles", "open_to_all", "sensitive_unmapped"];
    const rows = coverage.map((r) => [
      r.to, r.label.replace(/,/g, ";"), r.mapped ? "yes" : "no",
      r.navRoles.join("|"), r.effectiveRoles.join("|"),
      r.isOpenToAll ? "yes" : "no", r.sensitive ? "yes" : "no",
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "rbac-coverage.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" /> Role Access Matrix
          </h1>
          <p className="text-sm text-muted-foreground">
            Audit which roles can open which routes and perform which sensitive actions.
            Source of truth: <span className="font-mono">src/lib/rbac-matrix.ts</span>.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-4 w-4 mr-1.5" /> Export CSV
        </Button>
      </div>

      {/* coverage KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3"><div className="text-xs text-muted-foreground">Nav routes</div><div className="text-2xl font-semibold">{stats.total}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Explicitly mapped</div><div className="text-2xl font-semibold text-emerald-600">{stats.mapped}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Nav-gated only</div><div className="text-2xl font-semibold text-amber-600">{stats.navOnly}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Open to all</div><div className="text-2xl font-semibold">{stats.open}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Sensitive unmapped</div><div className="text-2xl font-semibold text-rose-600">{stats.sensitive}</div></Card>
      </div>

      {/* search */}
      <div className="relative max-w-sm">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by path, label or action…" className="pl-9" />
      </div>

      <Tabs defaultValue="coverage">
        <TabsList>
          <TabsTrigger value="coverage">Coverage ({stats.total})</TabsTrigger>
          <TabsTrigger value="routes">Mapped routes ({routeEntries.length})</TabsTrigger>
          <TabsTrigger value="actions">Actions ({actionEntries.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="coverage" className="space-y-3 mt-4">
          <div className="flex flex-wrap gap-2">
            {([
              ["all", `All (${stats.total})`],
              ["unmapped", `Unmapped (${stats.total - stats.mapped})`],
              ["open", `Open to all (${stats.open})`],
              ["sensitive", `Sensitive ⚠ (${stats.sensitive})`],
            ] as const).map(([k, l]) => (
              <Button key={k} size="sm" variant={scope === k ? "default" : "outline"} onClick={() => setScope(k)}>{l}</Button>
            ))}
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Status</th>
                    <th className="text-left px-3 py-2 font-medium">Path</th>
                    <th className="text-left px-3 py-2 font-medium">Label</th>
                    <th className="text-left px-3 py-2 font-medium">Effective roles</th>
                    <th className="px-3 py-2 font-medium w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No routes match.</td></tr>
                  )}
                  {filtered.map((r) => (
                    <tr key={r.to} className="border-t hover:bg-muted/20">
                      <td className="px-3 py-1.5">
                        {r.sensitive ? (
                          <Badge variant="destructive" className="gap-1 text-[10px]"><AlertTriangle className="h-3 w-3" /> Sensitive open</Badge>
                        ) : r.mapped ? (
                          <Badge className="gap-1 text-[10px] bg-emerald-600 hover:bg-emerald-600"><ShieldCheck className="h-3 w-3" /> Mapped</Badge>
                        ) : r.navRoles.length ? (
                          <Badge variant="secondary" className="gap-1 text-[10px]"><ShieldCheck className="h-3 w-3" /> Nav-gated</Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-[10px]"><ShieldOff className="h-3 w-3" /> Open</Badge>
                        )}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[11px]">{r.to}</td>
                      <td className="px-3 py-1.5">{r.label}</td>
                      <td className="px-3 py-1.5">
                        {r.effectiveRoles.length === 0 ? (
                          <span className="text-muted-foreground italic">any signed-in user</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {r.effectiveRoles.map((role) => (
                              <Badge key={role} variant="outline" className="text-[10px]">{role.replace("_", " ")}</Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <Button asChild size="icon" variant="ghost" className="h-7 w-7">
                          <Link to={r.to as any}><ExternalLink className="h-3.5 w-3.5" /></Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <p className="text-xs text-muted-foreground">
            <strong>Mapped</strong> routes are enforced by <span className="font-mono">RoleGuard</span> in <span className="font-mono">beforeLoad</span>.
            <strong> Nav-gated</strong> routes are only hidden from the sidebar — add them to <span className="font-mono">ROUTE_ROLES</span> to enforce server-side.
            <strong> Sensitive open</strong> routes match keywords like <em>admin / payroll / finance / approve / export</em> but have no role gate — review urgently.
          </p>
        </TabsContent>

        <TabsContent value="routes" className="space-y-3 mt-4">
          <MatrixTable entries={routeEntries} />
        </TabsContent>

        <TabsContent value="actions" className="space-y-3 mt-4">
          <MatrixTable entries={actionEntries} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
