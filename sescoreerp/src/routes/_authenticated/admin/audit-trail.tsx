import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, History, ArrowRight } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/admin/audit-trail")({
  component: AuditTrailPage,
});

type ChangeRow = {
  id: string;
  entity_type: string;
  entity_id: string;
  field: string;
  old_value: any;
  new_value: any;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  created_at: string;
};

function fmtVal(v: any): string {
  if (v == null) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function AuditTrailPage() {
  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [actor, setActor] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["record_change_log", entityType, entityId, actor],
    queryFn: async () => {
      let q = supabase
        .from("record_change_log" as never)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (entityType) q = q.eq("entity_type", entityType);
      if (entityId) q = q.eq("entity_id", entityId);
      if (actor) q = q.ilike("actor_name", `%${actor}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ChangeRow[];
    },
  });

  // Group by entity + timestamp window (changes from same actor within 5s on same record)
  const grouped: Array<{ key: string; entity_type: string; entity_id: string; actor_name: string | null; actor_role: string | null; when: string; rows: ChangeRow[] }> = [];
  for (const r of data ?? []) {
    const last = grouped[grouped.length - 1];
    const sameBucket =
      last &&
      last.entity_id === r.entity_id &&
      last.entity_type === r.entity_type &&
      last.actor_name === r.actor_name &&
      Math.abs(new Date(last.when).getTime() - new Date(r.created_at).getTime()) < 5000;
    if (sameBucket) {
      last.rows.push(r);
    } else {
      grouped.push({
        key: r.id,
        entity_type: r.entity_type,
        entity_id: r.entity_id,
        actor_name: r.actor_name,
        actor_role: r.actor_role,
        when: r.created_at,
        rows: [r],
      });
    }
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <History className="h-6 w-6" /> Audit Trail (Field-Level)
        </h1>
        <p className="text-sm text-muted-foreground">
          Before/after diffs for every tracked field. For high-level action log see <a className="underline" href="/admin/audit">Audit Log</a>.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Filters</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-2 md:grid-cols-4">
            <Input placeholder="Entity type (e.g. purchase_orders)" value={entityType} onChange={(e) => setEntityType(e.target.value)} />
            <Input placeholder="Entity ID (UUID)" value={entityId} onChange={(e) => setEntityId(e.target.value)} />
            <Input placeholder="Actor name…" value={actor} onChange={(e) => setActor(e.target.value)} />
            <Button onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Refresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="p-12 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
      ) : grouped.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-sm text-muted-foreground">
          No change records. Field-level changes appear here once tracked tables are updated.
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {grouped.map((g) => (
            <Card key={g.key}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-sm font-medium">
                      {g.entity_type}{" "}
                      <span className="font-mono text-xs text-muted-foreground">· {g.entity_id.slice(0, 8)}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {g.actor_name ?? "system"}
                      {g.actor_role ? <> · <Badge variant="outline" className="text-xs">{g.actor_role}</Badge></> : null}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {format(new Date(g.when), "dd MMM yyyy HH:mm:ss")}
                  </div>
                </div>
                <div className="space-y-1.5">
                  {g.rows.map((r) => (
                    <div key={r.id} className="grid grid-cols-[140px_1fr_auto_1fr] gap-2 items-center text-sm">
                      <div className="font-mono text-xs text-muted-foreground truncate">{r.field}</div>
                      <div className="text-xs bg-destructive/10 text-destructive rounded px-2 py-1 truncate font-mono">
                        {fmtVal(r.old_value)}
                      </div>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      <div className="text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded px-2 py-1 truncate font-mono">
                        {fmtVal(r.new_value)}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
