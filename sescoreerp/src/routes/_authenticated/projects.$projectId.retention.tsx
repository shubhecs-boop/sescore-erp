import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$projectId/retention")({ component: RetentionPage });

const REASONS = ["completion", "dlp_expiry", "partial", "other"] as const;

function RetentionPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);

  const { data: balances = [], isLoading } = useQuery({
    queryKey: ["retention-bal", projectId],
    queryFn: async () =>
      (await supabase
        .from("v_sc_retention_balance")
        .select("*,vendors:subcontractor_id(name),work_orders:wo_id(wo_no,status)")
        .eq("project_id", projectId)).data ?? [],
  });

  const { data: releases = [] } = useQuery({
    queryKey: ["retention-rel", projectId],
    queryFn: async () =>
      (await supabase
        .from("sc_retention_releases")
        .select("*,vendors:subcontractor_id(name),work_orders:wo_id(wo_no)")
        .eq("project_id", projectId)
        .order("release_date", { ascending: false })).data ?? [],
  });

  function openRelease(b: any) {
    setEdit({
      wo_id: b.wo_id,
      subcontractor_id: b.subcontractor_id,
      project_id: projectId,
      release_date: new Date().toISOString().slice(0, 10),
      amount: Number(b.retention_balance || 0),
      reason: "completion",
      _wo_no: b.work_orders?.wo_no,
      _vendor: b.vendors?.name,
      _max: Number(b.retention_balance || 0),
    });
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!Number(edit.amount)) throw new Error("Amount required");
      if (Number(edit.amount) > edit._max + 0.01) throw new Error(`Amount exceeds balance (${fmtINR(edit._max)})`);
      const payload = {
        wo_id: edit.wo_id,
        subcontractor_id: edit.subcontractor_id,
        project_id: edit.project_id,
        release_date: edit.release_date,
        amount: Number(edit.amount),
        reason: edit.reason,
        reference: edit.reference || null,
        notes: edit.notes || null,
      };
      const { error } = await supabase.from("sc_retention_releases").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Retention released");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["retention-bal", projectId] });
      qc.invalidateQueries({ queryKey: ["retention-rel", projectId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const totals = useMemo(() => {
    const list = balances as any[];
    return {
      held: list.reduce((s, b) => s + Number(b.retention_held || 0), 0),
      released: list.reduce((s, b) => s + Number(b.retention_released || 0), 0),
      balance: list.reduce((s, b) => s + Number(b.retention_balance || 0), 0),
    };
  }, [balances]);

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 mb-3">
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Total held</div><div className="text-lg font-semibold font-mono">{fmtINR(totals.held)}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Released</div><div className="text-lg font-semibold font-mono">{fmtINR(totals.released)}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Outstanding</div><div className="text-lg font-semibold font-mono text-primary">{fmtINR(totals.balance)}</div></CardContent></Card>
      </div>

      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="text-sm font-semibold mb-2">Retention by work order</div>
          {isLoading ? (
            <div className="text-sm text-muted-foreground py-6 text-center"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Loading…</div>
          ) : !balances.length ? (
            <div className="flex flex-col items-center py-10 text-muted-foreground"><ShieldCheck className="h-8 w-8 mb-2 opacity-50" /><div className="text-sm">No subcontractor work orders yet</div></div>
          ) : (
            <div className="grid gap-1 text-xs">
              <div className="grid grid-cols-12 gap-2 text-[10px] uppercase text-muted-foreground border-b pb-1">
                <div className="col-span-2">WO</div>
                <div className="col-span-3">Subcontractor</div>
                <div className="col-span-2 text-right">Held</div>
                <div className="col-span-2 text-right">Released</div>
                <div className="col-span-2 text-right">Balance</div>
                <div className="col-span-1"></div>
              </div>
              {(balances as any[]).map((b) => (
                <div key={b.wo_id} className="grid grid-cols-12 gap-2 items-center py-1.5 border-b">
                  <div className="col-span-2 font-mono">{b.work_orders?.wo_no ?? "—"}</div>
                  <div className="col-span-3 truncate">{b.vendors?.name ?? "—"}</div>
                  <div className="col-span-2 text-right font-mono">{fmtINR(b.retention_held)}</div>
                  <div className="col-span-2 text-right font-mono">{fmtINR(b.retention_released)}</div>
                  <div className="col-span-2 text-right font-mono font-semibold">{fmtINR(b.retention_balance)}</div>
                  <div className="col-span-1 text-right">
                    <Button size="sm" variant="outline" disabled={Number(b.retention_balance || 0) <= 0} onClick={() => openRelease(b)}>Release</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="text-sm font-semibold mb-2">Release history ({releases.length})</div>
          {!releases.length ? (
            <div className="text-xs text-muted-foreground py-2">No releases yet.</div>
          ) : (
            <div className="grid gap-1 text-xs">
              {(releases as any[]).map((r) => (
                <div key={r.id} className="grid grid-cols-12 gap-2 items-center py-1 border-b">
                  <div className="col-span-2">{r.release_date}</div>
                  <div className="col-span-2 font-mono">{r.work_orders?.wo_no ?? "—"}</div>
                  <div className="col-span-3 truncate">{r.vendors?.name ?? "—"}</div>
                  <div className="col-span-2 capitalize"><Badge variant="outline">{r.reason?.replace("_", " ")}</Badge></div>
                  <div className="col-span-2 text-right font-mono font-semibold">{fmtINR(r.amount)}</div>
                  <div className="col-span-1 truncate text-right text-muted-foreground">{r.reference}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Release retention</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-3">
                <div className="text-xs text-muted-foreground">{edit._wo_no} · {edit._vendor} · Available <b>{fmtINR(edit._max)}</b></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Release date</Label><Input type="date" value={edit.release_date} onChange={(e) => setEdit({ ...edit, release_date: e.target.value })} /></div>
                  <div><Label>Amount (₹)</Label><Input type="number" max={edit._max} value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: Number(e.target.value) })} /></div>
                  <div className="col-span-2">
                    <Label>Reason</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={edit.reason} onChange={(e) => setEdit({ ...edit, reason: e.target.value })}>
                      {REASONS.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2"><Label>Reference / payment voucher</Label><Input value={edit.reference ?? ""} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} /></div>
                  <div className="col-span-2"><Label>Notes</Label><Input value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
                </div>
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Release</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
