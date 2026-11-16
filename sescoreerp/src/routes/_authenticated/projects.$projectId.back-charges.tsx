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
import { Plus, Loader2, AlertOctagon } from "lucide-react";
import { toast } from "sonner";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$projectId/back-charges")({ component: BackChargesPage });

const TYPES = ["material", "damage", "labor", "delay", "rework", "other"] as const;
const STATUSES = ["pending", "applied", "waived"] as const;

function BackChargesPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [filter, setFilter] = useState<string>("all");

  const { data: list = [], isLoading } = useQuery({
    queryKey: ["bc", projectId],
    queryFn: async () => (await supabase.from("sc_back_charges").select("*,vendors:subcontractor_id(name),work_orders(wo_no)").eq("project_id", projectId).order("charge_date", { ascending: false })).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["bc-subs", projectId],
    queryFn: async () => (await supabase.from("vendors").select("id,name").eq("is_subcontractor", true).order("name")).data ?? [],
  });
  const { data: wos = [] } = useQuery({
    queryKey: ["bc-wos", projectId],
    queryFn: async () => (await supabase.from("work_orders").select("id,wo_no,subcontractor_id").eq("project_id", projectId).not("subcontractor_id", "is", null)).data ?? [],
  });

  function openNew() {
    setEdit({ charge_no: `BC-${Date.now().toString().slice(-6)}`, charge_date: new Date().toISOString().slice(0, 10), type: "material", status: "pending", amount: 0 });
    setOpen(true);
  }
  function openEdit(b: any) { setEdit({ ...b }); setOpen(true); }

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.charge_no?.trim()) throw new Error("Charge # required");
      if (!edit.subcontractor_id) throw new Error("Pick subcontractor");
      if (!edit.description?.trim()) throw new Error("Description required");
      if (!Number(edit.amount)) throw new Error("Amount required");
      const payload = {
        charge_no: edit.charge_no,
        wo_id: edit.wo_id || null,
        project_id: projectId,
        subcontractor_id: edit.subcontractor_id,
        charge_date: edit.charge_date,
        type: edit.type,
        description: edit.description,
        amount: Number(edit.amount),
        status: edit.status,
        applied_at: edit.status === "applied" ? new Date().toISOString() : null,
        evidence_url: edit.evidence_url || null,
      };
      if (edit.id) {
        const { error } = await supabase.from("sc_back_charges").update(payload).eq("id", edit.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("sc_back_charges").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["bc", projectId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const filtered = (list as any[]).filter((c) => filter === "all" ? true : c.status === filter);
  const summary = useMemo(() => {
    const pend = (list as any[]).filter((c) => c.status === "pending");
    const appl = (list as any[]).filter((c) => c.status === "applied");
    return {
      pendingCount: pend.length, pendingAmt: pend.reduce((s, c) => s + Number(c.amount || 0), 0),
      appliedAmt: appl.reduce((s, c) => s + Number(c.amount || 0), 0),
    };
  }, [list]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Pending: <b className="text-foreground">{summary.pendingCount}</b> ({fmtINR(summary.pendingAmt)})</span>
          <span className="text-muted-foreground">Applied: <b className="text-foreground">{fmtINR(summary.appliedAmt)}</b></span>
          <select className="h-7 rounded border bg-background px-2 text-xs capitalize" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" />New Back-charge</Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin mr-2" />Loading…</div>
      ) : !filtered.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <AlertOctagon className="h-8 w-8 mb-2 opacity-50" />
          <div className="text-sm">No back-charges</div>
        </div>
      ) : (
        <div className="grid gap-2">
          {filtered.map((c: any) => (
            <Card key={c.id} className="cursor-pointer hover:bg-accent/30" onClick={() => openEdit(c)}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm">{c.charge_no}</span>
                    <Badge variant={c.status === "applied" ? "default" : c.status === "waived" ? "secondary" : "outline"} className="capitalize">{c.status}</Badge>
                    <Badge variant="outline" className="capitalize">{c.type}</Badge>
                    <span className="text-xs text-muted-foreground">{c.vendors?.name ?? "—"}{c.work_orders?.wo_no ? ` · ${c.work_orders.wo_no}` : ""}</span>
                  </div>
                  <div className="text-xs text-muted-foreground truncate mt-0.5">{c.description}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold text-destructive">−{fmtINR(c.amount)}</div>
                  <div className="text-[10px] text-muted-foreground">{c.charge_date}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Edit" : "New"} Back-charge</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Charge #</Label><Input value={edit.charge_no} onChange={(e) => setEdit({ ...edit, charge_no: e.target.value })} /></div>
                  <div><Label>Date</Label><Input type="date" value={edit.charge_date} onChange={(e) => setEdit({ ...edit, charge_date: e.target.value })} /></div>
                  <div>
                    <Label>Subcontractor</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={edit.subcontractor_id ?? ""} onChange={(e) => setEdit({ ...edit, subcontractor_id: e.target.value })}>
                      <option value="">— select —</option>
                      {(subs as any[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Work order (optional)</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={edit.wo_id ?? ""} onChange={(e) => setEdit({ ...edit, wo_id: e.target.value })}>
                      <option value="">— none —</option>
                      {(wos as any[]).filter((w) => !edit.subcontractor_id || w.subcontractor_id === edit.subcontractor_id).map((w) => <option key={w.id} value={w.id}>{w.wo_no}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Type</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                      {TYPES.map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div><Label>Amount (₹)</Label><Input type="number" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: Number(e.target.value) })} /></div>
                  <div className="col-span-2"><Label>Description</Label><textarea className="w-full min-h-16 rounded-md border bg-background p-2 text-sm" value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
                  <div className="col-span-2"><Label>Evidence URL</Label><Input value={edit.evidence_url ?? ""} onChange={(e) => setEdit({ ...edit, evidence_url: e.target.value })} placeholder="link to photo / document" /></div>
                  <div className="col-span-2">
                    <Label>Status</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <p className="text-[10px] text-muted-foreground mt-1">Set to "applied" once netted off in an RA bill. "Waived" removes from running totals.</p>
                  </div>
                </div>
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
