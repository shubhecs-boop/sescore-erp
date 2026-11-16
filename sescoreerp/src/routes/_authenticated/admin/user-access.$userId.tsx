import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ROUTE_ROLES } from "@/lib/rbac-matrix";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, Save } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/user-access/$userId")({
  component: withRoleGate("/admin/users", PageAccessAdmin),
});

type Tri = "inherit" | "allow" | "deny";

interface Profile { id: string; full_name: string | null; email: string | null; }

function groupOf(path: string): string {
  const seg = path.split("/").filter(Boolean)[0] ?? "other";
  return seg.toUpperCase();
}

function PageAccessAdmin() {
  const { userId } = Route.useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Tri>>({});
  const [original, setOriginal] = useState<Record<string, Tri>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const routes = useMemo(() => Object.keys(ROUTE_ROLES).sort(), []);
  const grouped = useMemo(() => {
    const g: Record<string, string[]> = {};
    for (const r of routes) {
      const k = groupOf(r);
      (g[k] ??= []).push(r);
    }
    return g;
  }, [routes]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: p }, { data: ov }] = await Promise.all([
        supabase.from("profiles").select("id,full_name,email").eq("id", userId).maybeSingle(),
        (supabase as any).from("user_route_overrides").select("route_key,allowed").eq("user_id", userId),
      ]);
      setProfile((p as Profile | null) ?? null);
      const map: Record<string, Tri> = {};
      for (const r of (ov as { route_key: string; allowed: boolean }[] | null) ?? []) {
        map[r.route_key] = r.allowed ? "allow" : "deny";
      }
      setOverrides(map);
      setOriginal(map);
      setLoading(false);
    })();
  }, [userId]);

  const setTri = (route: string, v: Tri) => {
    setOverrides((prev) => {
      const next = { ...prev };
      if (v === "inherit") delete next[route]; else next[route] = v;
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      // Compute diff
      const toUpsert: { user_id: string; route_key: string; allowed: boolean }[] = [];
      const toDelete: string[] = [];
      const keys = new Set([...Object.keys(overrides), ...Object.keys(original)]);
      for (const k of keys) {
        const cur = overrides[k];
        const prev = original[k];
        if (cur === prev) continue;
        if (!cur) toDelete.push(k);
        else toUpsert.push({ user_id: userId, route_key: k, allowed: cur === "allow" });
      }
      if (toDelete.length) {
        const { error } = await (supabase as any)
          .from("user_route_overrides")
          .delete()
          .eq("user_id", userId)
          .in("route_key", toDelete);
        if (error) throw error;
      }
      if (toUpsert.length) {
        const { error } = await (supabase as any)
          .from("user_route_overrides")
          .upsert(toUpsert, { onConflict: "user_id,route_key" });
        if (error) throw error;
      }
      setOriginal(overrides);
      toast.success("Page access saved");
    } catch (e: any) {
      toast.error(e.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const dirty = JSON.stringify(overrides) !== JSON.stringify(original);

  if (loading) return <div className="p-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2">
            <Link to="/admin/users"><ArrowLeft className="h-4 w-4 mr-1" /> Back to users</Link>
          </Button>
          <h1 className="text-2xl font-semibold">Page access</h1>
          <p className="text-sm text-muted-foreground">
            {profile?.full_name || profile?.email || userId}
          </p>
        </div>
        <Button onClick={save} disabled={!dirty || saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
          Save changes
        </Button>
      </div>

      <p className="text-xs text-muted-foreground mb-4">
        <strong>Inherit</strong> = use role defaults. <strong>Allow</strong> = grant access regardless of role.
        <strong> Deny</strong> = hide this page from the user even if their role normally allows it. Super admin and admin always have access.
      </p>

      <div className="space-y-6">
        {Object.entries(grouped).map(([g, paths]) => (
          <div key={g} className="rounded-lg border bg-card">
            <div className="px-4 py-2 border-b bg-muted/30 font-semibold text-sm">{g}</div>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">Route</th>
                  <th className="text-left px-4 py-2 font-medium">Default roles</th>
                  <th className="text-left px-4 py-2 font-medium w-[260px]">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {paths.map((p) => {
                  const defaultRoles = (ROUTE_ROLES as any)[p] as string[];
                  const tri: Tri = overrides[p] ?? "inherit";
                  return (
                    <tr key={p}>
                      <td className="px-4 py-2 font-mono text-xs">{p}</td>
                      <td className="px-4 py-2">
                        {defaultRoles.length === 0 ? (
                          <Badge variant="secondary" className="text-[10px]">any signed-in</Badge>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {defaultRoles.map((r) => (
                              <Badge key={r} variant="outline" className="text-[10px]">{r}</Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <div className="inline-flex rounded-md border overflow-hidden">
                          {(["inherit", "allow", "deny"] as Tri[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setTri(p, opt)}
                              className={
                                "px-3 py-1 text-xs capitalize transition-colors " +
                                (tri === opt
                                  ? opt === "allow"
                                    ? "bg-emerald-600 text-white"
                                    : opt === "deny"
                                    ? "bg-rose-600 text-white"
                                    : "bg-muted"
                                  : "hover:bg-muted")
                              }
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
