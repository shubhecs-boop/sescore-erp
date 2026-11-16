import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { ACTION_ROLES } from "@/lib/rbac-matrix";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { seedDemoAccounts } from "@/lib/demo-seed.functions";
import type { AppRole } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Sparkles, Search, Copy, KeyRound } from "lucide-react";

// We expose a focused, business-friendly subset of roles in this editor.
const EDITABLE_ROLES: { role: AppRole; label: string }[] = [
  { role: "admin", label: "Admin" },
  { role: "hr", label: "HR" },
  { role: "accounts", label: "Finance" },
  { role: "project_manager", label: "Project Manager" },
  { role: "vendor", label: "Vendor" },
];

interface OverrideRow { role: AppRole; action: string; allowed: boolean }

export const Route = createFileRoute("/_authenticated/admin/permissions")({
  component: withRoleGate("/admin/permissions", PermissionsPage),
});

function PermissionsPage() {
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const seedFn = useServerFn(seedDemoAccounts);

  const allActions = useMemo(() => Object.keys(ACTION_ROLES).sort(), []);
  const filtered = useMemo(
    () => allActions.filter((a) => !q || a.toLowerCase().includes(q.toLowerCase())),
    [allActions, q],
  );

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("role_permission_overrides").select("role,action,allowed");
    if (error) toast.error(error.message);
    setOverrides((data as OverrideRow[]) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const isAllowed = (role: AppRole, action: string) => {
    const ov = overrides.find((o) => o.role === role && o.action === action);
    if (ov) return ov.allowed;
    return (ACTION_ROLES[action as keyof typeof ACTION_ROLES] as readonly AppRole[]).includes(role);
  };

  const toggle = async (role: AppRole, action: string, next: boolean) => {
    // Optimistic
    setOverrides((prev) => {
      const others = prev.filter((o) => !(o.role === role && o.action === action));
      return [...others, { role, action, allowed: next }];
    });
    const { error } = await supabase.from("role_permission_overrides").upsert({
      role, action, allowed: next, updated_at: new Date().toISOString(),
    }, { onConflict: "role,action" });
    if (error) { toast.error(error.message); load(); }
  };

  const resetRole = async (role: AppRole) => {
    if (!confirm(`Clear all overrides for ${role}? Defaults from the code matrix will apply.`)) return;
    const { error } = await supabase.from("role_permission_overrides").delete().eq("role", role);
    if (error) return toast.error(error.message);
    toast.success(`Reset ${role} to defaults`);
    load();
  };

  const handleSeed = async () => {
    setBusy(true);
    try {
      const r = await seedFn({ data: undefined });
      const ok = r.results.filter((x) => x.status !== "error").length;
      const errs = r.results.filter((x) => x.status === "error");
      toast.success(`${ok}/${r.results.length} demo accounts ready`);
      errs.forEach((e) => toast.error(`${e.email}: ${e.error}`));
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const copyAll = () => {
    const txt = DEMO_ACCOUNTS.map((a) => `${a.label}: ${a.email} / ${a.password}`).join("\n");
    navigator.clipboard.writeText(txt);
    toast.success("Demo credentials copied");
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px]">
      <div className="flex items-start justify-between gap-3 flex-col md:flex-row">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" /> Role Permissions
          </h1>
          <p className="text-sm text-muted-foreground">
            Toggle which sensitive actions each role can perform. Overrides win over the static defaults in <span className="font-mono text-xs">rbac-matrix.ts</span>.
          </p>
        </div>
      </div>

      {/* Demo accounts */}
      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-medium flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-500" /> Demo Credentials</h2>
            <p className="text-xs text-muted-foreground">One account per business role. Use them to preview the workspace without touching real users.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={copyAll}><Copy className="h-3.5 w-3.5 mr-1" /> Copy all</Button>
            <Button size="sm" onClick={handleSeed} disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <KeyRound className="h-3.5 w-3.5 mr-1" />}
              Seed / reset demo accounts
            </Button>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {DEMO_ACCOUNTS.map((a) => (
            <div key={a.email} className="rounded-lg border bg-muted/20 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{a.label}</span>
                <Badge variant="outline" className="text-[10px]">{a.role}</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">{a.description}</p>
              <div className="font-mono text-[11px] break-all bg-background rounded px-2 py-1.5 border">
                <div>{a.email}</div>
                <div className="text-muted-foreground">{a.password}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Permissions matrix */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-medium">Action permissions</h2>
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter actions…" className="pl-8 h-8 text-sm" />
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-muted-foreground text-sm"><Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading…</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 font-medium sticky left-0 bg-muted/40 min-w-[220px]">Action</th>
                  {EDITABLE_ROLES.map((r) => (
                    <th key={r.role} className="px-2 py-2 font-medium whitespace-nowrap text-center">
                      <div>{r.label}</div>
                      <button onClick={() => resetRole(r.role)} className="text-[10px] text-muted-foreground hover:text-primary mt-0.5">reset</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((action) => (
                  <tr key={action} className="border-t hover:bg-muted/20">
                    <td className="px-3 py-2 font-mono text-[11px] sticky left-0 bg-card">{action}</td>
                    {EDITABLE_ROLES.map((r) => {
                      const allowed = isAllowed(r.role, action);
                      const hasOverride = overrides.some((o) => o.role === r.role && o.action === action);
                      return (
                        <td key={r.role} className="px-2 py-1.5 text-center">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <Switch checked={allowed} onCheckedChange={(v) => toggle(r.role, action, v)} />
                            {hasOverride && <span className="text-[9px] text-amber-600">override</span>}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={EDITABLE_ROLES.length + 1} className="px-3 py-8 text-center text-muted-foreground">No matching actions.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">
          Note: route-level access (which menu pages a role can open) lives in <span className="font-mono">/admin/role-matrix</span>. This page controls in-page actions like creating, approving and exporting.
        </p>
      </Card>
    </div>
  );
}
