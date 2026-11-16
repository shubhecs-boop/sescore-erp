import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  listRunsWithApprovalState, getApprovalTrail,
  submitForApproval, approveRun, rejectRun, markRunPaid, reopenRun, addRunComment,
  bulkApproveRuns, bulkRejectRuns,
} from "@/lib/payroll-approval.functions";
import { getSlaSettings, updateSlaSettings, triggerSlaCheckNow } from "@/lib/payroll-sla.functions";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { toast } from "sonner";
import {
  CheckCircle2, XCircle, Send, RotateCcw, MessageSquare, History, Loader2, Banknote, ShieldCheck, Clock, Bell,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/payroll/approvals")({
  component: withRoleGate("/hrms/payroll/approvals", ApprovalsPage),
});

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const inr = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n || 0);

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "outline",
  processing: "secondary",
  pending_approval: "default",
  approved: "secondary",
  rejected: "destructive",
  paid: "secondary",
};

function ApprovalsPage() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const listFn = useServerFn(listRunsWithApprovalState);
  const trailFn = useServerFn(getApprovalTrail);
  const submitFn = useServerFn(submitForApproval);
  const approveFn = useServerFn(approveRun);
  const rejectFn = useServerFn(rejectRun);
  const paidFn = useServerFn(markRunPaid);
  const reopenFn = useServerFn(reopenRun);
  const commentFn = useServerFn(addRunComment);
  const bulkApproveFn = useServerFn(bulkApproveRuns);
  const bulkRejectFn = useServerFn(bulkRejectRuns);

  const [openRunId, setOpenRunId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | { kind: "submit" | "approve" | "reject" | "paid" | "reopen" | "comment"; runId: string }>(null);
  const [bulkDialog, setBulkDialog] = useState<null | "approve" | "reject">(null);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const isApprover = !!user && (roles?.includes("super_admin") || roles?.includes("admin") || roles?.includes("accounts"));
  const isMaker = !!user && (roles?.includes("super_admin") || roles?.includes("admin") || roles?.includes("hr"));

  const { data: runs = [], isLoading } = useQuery({ queryKey: ["approval-runs"], queryFn: () => listFn({}) });

  const { data: trail = [] } = useQuery({
    queryKey: ["approval-trail", openRunId],
    queryFn: () => trailFn({ data: { runId: openRunId! } }),
    enabled: !!openRunId,
  });

  const mut = useMutation({
    mutationFn: async () => {
      if (!dialog) return;
      const { runId, kind } = dialog;
      const t = text.trim();
      if (kind === "submit") return submitFn({ data: { runId, comment: t || undefined } });
      if (kind === "approve") return approveFn({ data: { runId, comment: t } });
      if (kind === "reject") return rejectFn({ data: { runId, reason: t } });
      if (kind === "paid") return paidFn({ data: { runId, comment: t || undefined } });
      if (kind === "reopen") return reopenFn({ data: { runId, comment: t } });
      if (kind === "comment") return commentFn({ data: { runId, comment: t } });
    },
    onSuccess: () => {
      toast.success("Action recorded");
      qc.invalidateQueries({ queryKey: ["approval-runs"] });
      qc.invalidateQueries({ queryKey: ["approval-trail"] });
      setDialog(null); setText("");
    },
    onError: (e: any) => toast.error(e.message || "Failed"),
  });

  const bulkMut = useMutation({
    mutationFn: async () => {
      if (!bulkDialog) return;
      const ids = Array.from(selected);
      const t = text.trim();
      if (bulkDialog === "approve") return bulkApproveFn({ data: { runIds: ids, comment: t } });
      return bulkRejectFn({ data: { runIds: ids, reason: t } });
    },
    onSuccess: (res: any) => {
      const failed = res?.failed ?? 0;
      const ok = res?.succeeded ?? 0;
      if (failed === 0) toast.success(`${ok} run${ok === 1 ? "" : "s"} processed`);
      else toast.warning(`${ok} succeeded, ${failed} skipped`, {
        description: (res?.results || []).filter((r: any) => !r.ok).map((r: any) => r.error).join("; ").slice(0, 240),
      });
      qc.invalidateQueries({ queryKey: ["approval-runs"] });
      qc.invalidateQueries({ queryKey: ["approval-trail"] });
      setBulkDialog(null); setText(""); setSelected(new Set());
    },
    onError: (e: any) => toast.error(e.message || "Bulk action failed"),
  });

  const pendingRuns = (runs as any[]).filter((r) => r.status === "pending_approval");
  const selectableIds = pendingRuns
    .filter((r) => isApprover && r.submitted_by !== user?.id && r.processed_by !== user?.id)
    .map((r) => r.id);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelected;

  function toggleOne(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id); else next.delete(id);
    setSelected(next);
  }
  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(selectableIds) : new Set());
  }

  function actionsFor(run: any) {
    const canApprove = isApprover && run.submitted_by !== user?.id && run.processed_by !== user?.id;
    return (
      <div className="flex flex-wrap gap-1 justify-end">
        {(run.status === "draft" || run.status === "processing" || run.status === "rejected") && isMaker && (
          <Button size="sm" variant="outline" onClick={() => { setDialog({ kind: "submit", runId: run.id }); setText(""); }}>
            <Send className="h-3 w-3 mr-1" /> Submit
          </Button>
        )}
        {run.status === "pending_approval" && isApprover && (
          <>
            <Button size="sm" disabled={!canApprove} title={!canApprove ? "Maker cannot approve own submission" : ""}
              onClick={() => { setDialog({ kind: "approve", runId: run.id }); setText(""); }}>
              <CheckCircle2 className="h-3 w-3 mr-1" /> Approve
            </Button>
            <Button size="sm" variant="destructive" disabled={!canApprove}
              onClick={() => { setDialog({ kind: "reject", runId: run.id }); setText(""); }}>
              <XCircle className="h-3 w-3 mr-1" /> Reject
            </Button>
          </>
        )}
        {run.status === "approved" && isApprover && (
          <Button size="sm" variant="outline" onClick={() => { setDialog({ kind: "paid", runId: run.id }); setText(""); }}>
            <Banknote className="h-3 w-3 mr-1" /> Mark Paid
          </Button>
        )}
        {(run.status === "approved" || run.status === "rejected") && isMaker && (
          <Button size="sm" variant="ghost" onClick={() => { setDialog({ kind: "reopen", runId: run.id }); setText(""); }}>
            <RotateCcw className="h-3 w-3 mr-1" /> Reopen
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setOpenRunId(run.id)}>
          <History className="h-3 w-3 mr-1" /> Trail
        </Button>
      </div>
    );
  }

  const dialogTitle = {
    submit: "Submit for Approval",
    approve: "Approve Payroll Run",
    reject: "Reject Payroll Run",
    paid: "Mark Run as Paid",
    reopen: "Reopen Run (back to draft)",
    comment: "Add Comment",
  }[dialog?.kind ?? "comment"];

  const requiresText = dialog && ["approve", "reject", "reopen", "comment"].includes(dialog.kind);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <ShieldCheck className="h-7 w-7" /> Payroll Maker-Checker
        </h1>
        <p className="text-muted-foreground">Two-eyes workflow with approval comments and full audit trail per run.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Workflow States</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground flex flex-wrap gap-2">
          {Object.keys(STATUS_VARIANT).map((s) => <Badge key={s} variant={STATUS_VARIANT[s]}>{s}</Badge>)}
          <span className="ml-2">draft → pending_approval → approved → paid · or rejected → reopen → draft</span>
        </CardContent>
      </Card>

      <SlaSettingsCard canEdit={!!user && (roles?.includes("super_admin") || roles?.includes("admin") || roles?.includes("hr") || roles?.includes("accounts"))} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Payroll Runs</CardTitle>
          {isApprover && selected.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">{selected.size} selected</span>
              <Button size="sm" onClick={() => { setBulkDialog("approve"); setText(""); }}>
                <CheckCircle2 className="h-3 w-3 mr-1" /> Bulk Approve
              </Button>
              <Button size="sm" variant="destructive" onClick={() => { setBulkDialog("reject"); setText(""); }}>
                <XCircle className="h-3 w-3 mr-1" /> Bulk Reject
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    {isApprover && selectableIds.length > 0 && (
                      <Checkbox
                        checked={allSelected ? true : someSelected ? "indeterminate" : false}
                        onCheckedChange={(c) => toggleAll(!!c)}
                        aria-label="Select all eligible pending runs"
                      />
                    )}
                  </TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Gross (₹)</TableHead>
                  <TableHead className="text-right">Net (₹)</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Decision</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r: any) => {
                  const eligible = isApprover && r.status === "pending_approval"
                    && r.submitted_by !== user?.id && r.processed_by !== user?.id;
                  return (
                  <TableRow key={r.id} data-state={selected.has(r.id) ? "selected" : undefined}>
                    <TableCell>
                      {eligible && (
                        <Checkbox
                          checked={selected.has(r.id)}
                          onCheckedChange={(c) => toggleOne(r.id, !!c)}
                          aria-label={`Select run ${MONTHS[r.period_month - 1]} ${r.period_year}`}
                        />
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{MONTHS[r.period_month - 1]} {r.period_year}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANT[r.status] || "outline"}>{r.status}</Badge></TableCell>
                    <TableCell className="text-right">{inr(Number(r.total_gross))}</TableCell>
                    <TableCell className="text-right font-medium">{inr(Number(r.total_net))}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.status === "approved" && r.approved_at && (
                        <span className="text-green-600">✓ {new Date(r.approved_at).toLocaleDateString()}</span>
                      )}
                      {r.status === "rejected" && r.rejected_at && (
                        <span className="text-destructive">✗ {new Date(r.rejected_at).toLocaleDateString()}</span>
                      )}
                      {r.rejection_reason && <div className="text-muted-foreground italic max-w-[200px] truncate">{r.rejection_reason}</div>}
                    </TableCell>
                    <TableCell>{actionsFor(r)}</TableCell>
                  </TableRow>
                  );
                })}
                {!runs.length && (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No payroll runs yet</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Bulk action dialog */}
      <Drawer open={!!bulkDialog} onOpenChange={(o) => { if (!o) { setBulkDialog(null); setText(""); } }}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {bulkDialog === "approve" ? "Bulk Approve" : "Bulk Reject"} — {selected.size} run{selected.size === 1 ? "" : "s"}
            </DrawerTitle>
          </DrawerHeader>
          <p className="text-sm text-muted-foreground">
            The same comment will be recorded on every run's audit trail. Runs that aren't pending approval or that you submitted/processed will be skipped.
          </p>
          <Textarea
            placeholder={bulkDialog === "approve" ? "Approval comment (required)" : "Rejection reason (required, min 3 chars)"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={2000}
          />
          <DrawerFooter>
            <Button variant="outline" onClick={() => { setBulkDialog(null); setText(""); }}>Cancel</Button>
            <Button
              onClick={() => bulkMut.mutate()}
              disabled={bulkMut.isPending || (bulkDialog === "approve" ? !text.trim() : text.trim().length < 3)}
              variant={bulkDialog === "reject" ? "destructive" : "default"}
            >
              {bulkMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : `Confirm ${bulkDialog === "approve" ? "approval" : "rejection"}`}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Action dialog */}
      <Drawer open={!!dialog} onOpenChange={(o) => { if (!o) { setDialog(null); setText(""); } }}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{dialogTitle}</DrawerTitle></DrawerHeader>
          <Textarea
            placeholder={
              dialog?.kind === "reject" ? "Reason for rejection (required)" :
              dialog?.kind === "approve" ? "Approval comment (required)" :
              dialog?.kind === "reopen" ? "Why are you reopening this run?" :
              "Optional comment"
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
          />
          <DrawerFooter>
            <Button variant="outline" onClick={() => { setDialog(null); setText(""); }}>Cancel</Button>
            <Button
              onClick={() => mut.mutate()}
              disabled={mut.isPending || (!!requiresText && !text.trim())}
              variant={dialog?.kind === "reject" ? "destructive" : "default"}
            >
              {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Audit trail dialog */}
      <Drawer open={!!openRunId} onOpenChange={(o) => !o && setOpenRunId(null)}>
        <DrawerContent size="lg">
          <DrawerHeader><DrawerTitle>Audit Trail</DrawerTitle></DrawerHeader>
          <div className="max-h-[60vh] overflow-y-auto space-y-3">
            {!trail.length && <p className="text-sm text-muted-foreground">No actions logged yet.</p>}
            {trail.map((t: any) => (
              <div key={t.id} className="border-l-2 border-primary pl-3 py-1">
                <div className="flex items-center gap-2 text-sm">
                  <Badge variant="outline" className="uppercase text-xs">{t.action}</Badge>
                  <span className="font-medium">{t.actor_name}</span>
                  {t.actor_role && <span className="text-xs text-muted-foreground">({t.actor_role})</span>}
                  <span className="ml-auto text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()}</span>
                </div>
                {t.previous_status !== t.new_status && (
                  <div className="text-xs text-muted-foreground mt-1">
                    {t.previous_status} → <strong>{t.new_status}</strong>
                  </div>
                )}
                {t.comment && <div className="text-sm mt-1 bg-muted/30 rounded p-2">{t.comment}</div>}
              </div>
            ))}
          </div>
          <DrawerFooter className="gap-2 sm:justify-between">
            <Button variant="ghost" size="sm" onClick={() => {
              setDialog({ kind: "comment", runId: openRunId! }); setText(""); setOpenRunId(null);
            }}>
              <MessageSquare className="h-3 w-3 mr-1" /> Add comment
            </Button>
            <Button variant="outline" onClick={() => setOpenRunId(null)}>Close</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function SlaSettingsCard({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getSlaSettings);
  const updateFn = useServerFn(updateSlaSettings);
  const triggerFn = useServerFn(triggerSlaCheckNow);

  const { data: settings, isLoading } = useQuery({
    queryKey: ["payroll-sla-settings"],
    queryFn: () => getFn({}),
  });

  const [reminderH, setReminderH] = useState<number>(24);
  const [escalationH, setEscalationH] = useState<number>(48);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [hydrated, setHydrated] = useState(false);

  if (settings && !hydrated) {
    setReminderH(Number(settings.reminder_hours ?? 24));
    setEscalationH(Number(settings.escalation_hours ?? 48));
    setEnabled(Boolean(settings.enabled ?? true));
    setHydrated(true);
  }

  const saveMut = useMutation({
    mutationFn: () => updateFn({ data: { reminder_hours: reminderH, escalation_hours: escalationH, enabled } }),
    onSuccess: () => {
      toast.success("SLA settings saved");
      qc.invalidateQueries({ queryKey: ["payroll-sla-settings"] });
    },
    onError: (e: any) => toast.error(e.message || "Save failed"),
  });

  const runNowMut = useMutation({
    mutationFn: () => triggerFn({}),
    onSuccess: (r: any) => {
      toast.success(`SLA scan complete`, {
        description: `Reminders sent: ${r?.reminders ?? 0} • Escalations sent: ${r?.escalations ?? 0} • Scanned: ${r?.scanned ?? 0}`,
      });
      qc.invalidateQueries({ queryKey: ["approval-runs"] });
    },
    onError: (e: any) => toast.error(e.message || "Run failed"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" /> Approval SLA & Escalation
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Pending-approval runs trigger an in-app reminder after the reminder window, and an escalation to admins after the escalation window. The SLA scan runs automatically every hour.
            </p>
            <div className="grid gap-4 md:grid-cols-4 items-end">
              <div className="space-y-1">
                <Label htmlFor="reminderH">Reminder window (hours)</Label>
                <Input
                  id="reminderH" type="number" min={1} max={720}
                  value={reminderH} disabled={!canEdit}
                  onChange={(e) => setReminderH(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="escalationH">Escalation window (hours)</Label>
                <Input
                  id="escalationH" type="number" min={1} max={720}
                  value={escalationH} disabled={!canEdit}
                  onChange={(e) => setEscalationH(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="slaEnabled">Enabled</Label>
                <div className="h-10 flex items-center gap-2">
                  <Switch id="slaEnabled" checked={enabled} disabled={!canEdit} onCheckedChange={setEnabled} />
                  <span className="text-sm text-muted-foreground">{enabled ? "Active" : "Paused"}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => saveMut.mutate()} disabled={!canEdit || saveMut.isPending}>
                  {saveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </Button>
                <Button variant="outline" onClick={() => runNowMut.mutate()} disabled={!canEdit || runNowMut.isPending}>
                  {runNowMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : (<><Bell className="h-4 w-4 mr-1" /> Run scan now</>)}
                </Button>
              </div>
            </div>
            {escalationH < reminderH && (
              <p className="text-sm text-destructive">Escalation window must be greater than or equal to the reminder window.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
