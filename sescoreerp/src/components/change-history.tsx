import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { History } from "lucide-react";

export function ChangeHistory({ entityType, entityId }: { entityType: "quote" | "contract"; entityId: string }) {
  const { data: rows = [] } = useQuery({
    queryKey: ["change-log", entityType, entityId],
    queryFn: async () =>
      (await (supabase as any)
        .from("record_change_log")
        .select("*")
        .eq("entity_type", entityType)
        .eq("entity_id", entityId)
        .order("created_at", { ascending: false })
        .limit(200)).data ?? [],
  });

  const fmt = (v: any) => {
    if (v === null || v === undefined) return <span className="italic text-muted-foreground">empty</span>;
    if (typeof v === "string") return v;
    return JSON.stringify(v);
  };

  return (
    <Card>
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-primary" /> Change history
        </h3>
        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No edits recorded yet.</p>
        ) : (
          <div className="border rounded-md divide-y max-h-96 overflow-auto">
            {(rows as any[]).map((r) => (
              <div key={r.id} className="p-2 text-xs grid grid-cols-12 gap-2">
                <div className="col-span-2 font-mono text-muted-foreground">{r.field}</div>
                <div className="col-span-5 truncate">
                  <span className="text-rose-600">{fmt(r.old_value)}</span>
                  <span className="mx-1 text-muted-foreground">→</span>
                  <span className="text-emerald-600">{fmt(r.new_value)}</span>
                </div>
                <div className="col-span-3 truncate">
                  <span className="font-medium">{r.actor_name ?? "—"}</span>{" "}
                  <span className="text-muted-foreground capitalize">({r.actor_role?.replaceAll("_", " ") ?? "—"})</span>
                </div>
                <div className="col-span-2 text-right text-muted-foreground">
                  {new Date(r.created_at).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
