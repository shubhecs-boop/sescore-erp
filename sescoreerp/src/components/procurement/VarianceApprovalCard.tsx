import { useEffect, useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ShieldCheck, Send, MessageSquare } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  ApprovalActionRow, ApprovalRequestRow, STATUS_META,
  decide, getActions, getRequestForInvoice, submitForReview,
} from "@/lib/approvals/variance";
import { VarianceDecisionDialog } from "./VarianceDecisionDialog";

interface Props {
  invoiceId: string;
  variance: number;
  onChanged?: () => void;
}

export function VarianceApprovalCard({ invoiceId, variance, onChanged }: Props) {
  const { user, hasRole } = useAuth();
  const canDecide = hasRole(["super_admin", "admin", "accounts"]);
  const canRaise  = hasRole(["super_admin", "admin", "accounts", "purchase_manager"]);

  const [request, setRequest] = useState<ApprovalRequestRow | null>(null);
  const [actions, setActions] = useState<ApprovalActionRow[]>([]);
  const [profiles, setProfiles] = useState<Map<string, { full_name: string | null; email: string | null }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<null | "submit" | "approved" | "rejected" | "changes_requested">(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const r = await getRequestForInvoice(invoiceId);
      setRequest(r);
      const a = r ? await getActions(r.id) : [];
      setActions(a);
      const ids = Array.from(new Set([
        ...(r?.raised_by ? [r.raised_by] : []),
        ...a.map((x) => x.acted_by).filter(Boolean) as string[],
      ]));
      if (ids.length) {
        const { data } = await supabase.from("profiles").select("id,full_name,email").in("id", ids);
        const m = new Map<string, { full_name: string | null; email: string | null }>();
        (data ?? []).forEach((p: any) => m.set(p.id, { full_name: p.full_name, email: p.email }));
        setProfiles(m);
      } else {
        setProfiles(new Map());
      }
    } catch (e: any) {
      toast.error(e.message ?? "Failed to load approval");
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => { reload(); }, [reload]);

  const nameOf = (id: string | null) =>
    id ? (profiles.get(id)?.full_name || profiles.get(id)?.email || "User") : "—";

  const handleConfirm = async (note: string) => {
    if (!user) return;
    setBusy(true);
    try {
      if (mode === "submit") {
        await submitForReview({ invoiceId, variance, comment: note, userId: user.id });
        toast.success("Sent for accounts review");
      } else if (mode && request) {
        await decide({ requestId: request.id, invoiceId, decision: mode, comment: note, userId: user.id });
        toast.success(`Variance ${mode === "changes_requested" ? "sent back" : mode}`);
      }
      setMode(null);
      await reload();
      onChanged?.();
    } catch (e: any) {
      toast.error(e.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  const status = request?.status as string | undefined;
  const meta = status ? STATUS_META[status] : null;
  const canResubmit = canRaise && (status === "rejected" || status === "changes_requested");
  const canRaiseFresh = canRaise && !request;

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" />
          <h2 className="font-semibold">Variance approval</h2>
          {meta && <Badge className={meta.cls}>{meta.label}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          {canRaiseFresh && (
            <Button size="sm" onClick={() => setMode("submit")}>
              <Send className="w-4 h-4 mr-1" />Send for accounts review
            </Button>
          )}
          {canResubmit && (
            <Button size="sm" variant="outline" onClick={() => setMode("submit")}>
              <Send className="w-4 h-4 mr-1" />Resubmit
            </Button>
          )}
          {canDecide && status === "pending" && (
            <>
              <Button size="sm" onClick={() => setMode("approved")}>Approve</Button>
              <Button size="sm" variant="outline" onClick={() => setMode("changes_requested")}>Request changes</Button>
              <Button size="sm" variant="destructive" onClick={() => setMode("rejected")}>Reject</Button>
            </>
          )}
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground">Loading…</div>}

      {!loading && !request && (
        <div className="text-sm text-muted-foreground">
          No review on file. {canRaiseFresh
            ? "Submit this variance for accounts review."
            : "Awaiting submission by purchase or accounts."}
        </div>
      )}

      {!loading && request && (
        <>
          <div className="grid sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">Raised by</div>
              <div className="font-medium">{nameOf(request.raised_by)}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Raised at</div>
              <div className="font-medium">{request.raised_at ? format(new Date(request.raised_at), "dd MMM yyyy HH:mm") : "—"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Completed at</div>
              <div className="font-medium">{request.completed_at ? format(new Date(request.completed_at), "dd MMM yyyy HH:mm") : "—"}</div>
            </div>
          </div>

          <Separator className="my-4" />

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="w-4 h-4" />Audit trail
            </div>
            {actions.length === 0 && <div className="text-sm text-muted-foreground">No activity yet.</div>}
            {actions.map((a) => {
              const am = STATUS_META[a.action] ?? { label: a.action, cls: "bg-muted text-foreground" };
              return (
                <div key={a.id} className="rounded border p-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge className={am.cls}>{am.label}</Badge>
                      <span className="text-sm font-medium">{nameOf(a.acted_by)}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {a.acted_at ? format(new Date(a.acted_at), "dd MMM yyyy HH:mm") : ""}
                    </span>
                  </div>
                  {a.comment && <div className="text-sm mt-2 whitespace-pre-wrap">{a.comment}</div>}
                </div>
              );
            })}
          </div>
        </>
      )}

      <VarianceDecisionDialog
        open={mode !== null}
        onOpenChange={(v) => { if (!v) setMode(null); }}
        mode={mode ?? "submit"}
        onConfirm={handleConfirm}
        busy={busy}
      />
    </Card>
  );
}
