import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { signPOStep, signGRNStep } from "@/lib/procurement.functions";
import { signApprovalStep } from "@/lib/approvals.functions";
import { CheckCircle2, XCircle, Clock, PenLine, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

type Entity = "po" | "grn" | "quote" | "contract";

const STEPS: Record<Entity, { no: number; name: string }[]> = {
  po: [
    { no: 1, name: "Prepared" },
    { no: 2, name: "Approved" },
    { no: 3, name: "Released to vendor" },
  ],
  grn: [
    { no: 1, name: "Received" },
    { no: 2, name: "QC checked" },
    { no: 3, name: "Accepted" },
  ],
  quote: [
    { no: 1, name: "Drafted" },
    { no: 2, name: "Reviewed" },
    { no: 3, name: "Approved" },
  ],
  contract: [
    { no: 1, name: "Drafted" },
    { no: 2, name: "Legal Review" },
    { no: 3, name: "Approved" },
    { no: 4, name: "Signed" },
  ],
};

export function ApprovalTrail({ entityType, entityId }: { entityType: Entity; entityId: string }) {
  const qc = useQueryClient();
  const signPO = useServerFn(signPOStep);
  const signGRN = useServerFn(signGRNStep);
  const signApproval = useServerFn(signApprovalStep);
  const [comments, setComments] = useState<Record<number, string>>({});

  const { data: rows = [] } = useQuery({
    queryKey: ["approvals", entityType, entityId],
    queryFn: async () =>
      (await supabase
        .from("procurement_approvals")
        .select("*")
        .eq("entity_type", entityType)
        .eq("entity_id", entityId)
        .order("created_at", { ascending: true })).data ?? [],
  });

  const sign = useMutation({
    mutationFn: async (v: { step_no: number; step_name: string; action: "signed" | "rejected" }) => {
      const comment = comments[v.step_no] ?? null;
      if (entityType === "po") {
        return signPO({ data: { po_id: entityId, step_no: v.step_no, step_name: v.step_name, action: v.action, comment } });
      }
      if (entityType === "grn") {
        return signGRN({ data: { grn_id: entityId, step_no: v.step_no, step_name: v.step_name, action: v.action, comment } });
      }
      return signApproval({ data: { entity: entityType, id: entityId, step_no: v.step_no, step_name: v.step_name, action: v.action, comment } });
    },
    onSuccess: (_, v) => {
      toast.success(`${v.step_name} ${v.action}`);
      setComments({});
      qc.invalidateQueries({ queryKey: ["approvals", entityType, entityId] });
      qc.invalidateQueries({ queryKey: [entityType, entityId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const steps = STEPS[entityType];
  const latestByStep = new Map<number, any>();
  for (const r of rows as any[]) latestByStep.set(r.step_no, r);

  return (
    <Card className="mb-6">
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" /> Approval audit trail
        </h3>

        <div className="space-y-2 mb-4">
          {steps.map((s) => {
            const latest = latestByStep.get(s.no);
            const status = latest?.signature_status ?? "pending";
            const Icon = status === "signed" ? CheckCircle2 : status === "rejected" ? XCircle : Clock;
            const tone =
              status === "signed" ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/30"
              : status === "rejected" ? "text-rose-600 bg-rose-500/10 border-rose-500/30"
              : "text-muted-foreground bg-muted/40 border-border";
            return (
              <div key={s.no} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-3 flex items-center gap-2">
                  <Badge variant="outline" className={tone}>
                    <Icon className="h-3 w-3 mr-1" /> Step {s.no}
                  </Badge>
                  <span className="text-sm font-medium">{s.name}</span>
                </div>
                <div className="col-span-3 text-xs text-muted-foreground">
                  {latest ? (
                    <>
                      <div className="text-foreground font-medium">{latest.actor_name ?? "—"}</div>
                      <div className="capitalize">{latest.actor_role?.replaceAll("_", " ") ?? "—"}</div>
                    </>
                  ) : <span>Awaiting signature</span>}
                </div>
                <div className="col-span-2 text-xs text-muted-foreground">
                  {latest?.signed_at ? new Date(latest.signed_at).toLocaleString("en-IN") : "—"}
                </div>
                <Input
                  className="col-span-2 h-8 text-xs"
                  placeholder="Comment…"
                  disabled={status === "signed"}
                  value={comments[s.no] ?? latest?.comment ?? ""}
                  onChange={(e) => setComments({ ...comments, [s.no]: e.target.value })}
                />
                <div className="col-span-2 flex gap-1 justify-end">
                  {status !== "signed" && (
                    <>
                      <Button size="sm" variant="outline" className="h-8" onClick={() => sign.mutate({ step_no: s.no, step_name: s.name, action: "rejected" })} disabled={sign.isPending}>
                        Reject
                      </Button>
                      <Button size="sm" className="h-8" onClick={() => sign.mutate({ step_no: s.no, step_name: s.name, action: "signed" })} disabled={sign.isPending}>
                        <PenLine className="h-3 w-3 mr-1" /> Sign
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Signature history</h4>
          {rows.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No signatures recorded yet.</p>
          ) : (
            <div className="border rounded-md divide-y">
              {(rows as any[]).map((r) => (
                <div key={r.id} className="p-2 text-xs grid grid-cols-12 gap-2">
                  <div className="col-span-2 font-mono text-muted-foreground">#{r.step_no} {r.step_name}</div>
                  <div className="col-span-2">
                    <Badge variant="outline" className={
                      r.signature_status === "signed" ? "text-emerald-600 border-emerald-500/30"
                      : r.signature_status === "rejected" ? "text-rose-600 border-rose-500/30"
                      : "text-muted-foreground"
                    }>{r.signature_status}</Badge>
                  </div>
                  <div className="col-span-3"><span className="font-medium">{r.actor_name ?? "—"}</span> <span className="text-muted-foreground capitalize">({r.actor_role?.replaceAll("_"," ") ?? "—"})</span></div>
                  <div className="col-span-2 text-muted-foreground">{r.signed_at ? new Date(r.signed_at).toLocaleString("en-IN") : new Date(r.created_at).toLocaleString("en-IN")}</div>
                  <div className="col-span-3 text-muted-foreground italic truncate">{r.comment ?? ""}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
