import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  component: AuditLogPage,
});

function AuditLogPage() {
  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [action, setAction] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["activity_log", entityType, entityId, action],
    queryFn: async () => {
      let q = supabase
        .from("activity_log" as never)
        .select("id, created_at, actor_id, actor_role, action, entity_type, entity_id, ip, details")
        .order("created_at", { ascending: false })
        .limit(200);
      if (entityType) q = q.eq("entity_type", entityType);
      if (entityId) q = q.eq("entity_id", entityId);
      if (action) q = q.ilike("action", `%${action}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Audit Log</h1>
        <p className="text-sm text-muted-foreground">All sensitive actions across the system. Admins only.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 md:grid-cols-4">
            <Input placeholder="Entity type (e.g. quotations)" value={entityType} onChange={(e) => setEntityType(e.target.value)} />
            <Input placeholder="Entity ID" value={entityId} onChange={(e) => setEntityId(e.target.value)} />
            <Input placeholder="Action contains…" value={action} onChange={(e) => setAction(e.target.value)} />
            <Button onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Refresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
          ) : (data?.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No matching audit entries.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase">
                  <tr>
                    <th className="text-left p-2">When</th>
                    <th className="text-left p-2">Actor</th>
                    <th className="text-left p-2">Role</th>
                    <th className="text-left p-2">Action</th>
                    <th className="text-left p-2">Entity</th>
                    <th className="text-left p-2">IP</th>
                  </tr>
                </thead>
                <tbody>
                  {(data ?? []).map((r: any) => (
                    <tr key={r.id} className="border-t hover:bg-muted/30">
                      <td className="p-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</td>
                      <td className="p-2 font-mono text-xs">{r.actor_id?.slice(0, 8) ?? "—"}</td>
                      <td className="p-2"><Badge variant="outline">{r.actor_role ?? "—"}</Badge></td>
                      <td className="p-2 font-medium">{r.action}</td>
                      <td className="p-2 text-xs">{r.entity_type ?? "—"}{r.entity_id ? ` · ${String(r.entity_id).slice(0, 8)}` : ""}</td>
                      <td className="p-2 text-xs text-muted-foreground">{r.ip ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
