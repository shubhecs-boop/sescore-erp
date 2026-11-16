import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";
import { RoleGate } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/admin/workflows")({
  component: () => (
    <RoleGate route="/admin/workflows">
      <WorkflowsPage />
    </RoleGate>
  ),
});

function WorkflowsPage() {
  const queue = useQuery({
    queryKey: ["wf_pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workflow_instances" as never)
        .select(
          "id, entity_type, entity_id, status, current_step, started_at, definition:workflow_definitions(code,name,steps)",
        )
        .eq("status", "pending")
        .order("started_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const drainStats = useQuery({
    queryKey: ["notif_queue_stats"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notification_queue" as never)
        .select("status")
        .limit(1000);
      if (error) throw error;
      const rows = (data ?? []) as { status: string }[];
      const counts: Record<string, number> = {};
      for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
      return counts;
    },
    refetchInterval: 15_000,
  });

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Workflows & Notification Queue</h1>
        <p className="text-sm text-muted-foreground">
          Pending approval flows and the outbound notification queue health.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notification queue</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-3 flex-wrap">
          {drainStats.isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            ["queued", "sending", "sent", "failed", "cancelled"].map((s) => (
              <Badge key={s} variant={s === "failed" ? "destructive" : "secondary"}>
                {s}: {drainStats.data?.[s] ?? 0}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pending workflow instances</CardTitle>
        </CardHeader>
        <CardContent>
          {queue.isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : !queue.data?.length ? (
            <p className="text-sm text-muted-foreground">No pending workflows.</p>
          ) : (
            <div className="space-y-2">
              {queue.data.map((w) => (
                <div key={w.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <div className="font-medium">{w.definition?.name ?? w.definition?.code}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {w.entity_type} · {w.entity_id}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">step {w.current_step + 1}/{w.definition?.steps?.length ?? "?"}</Badge>
                    <Badge>{w.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
