import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Trash2, ListPlus, Loader2, FileText } from "lucide-react";
import { toast } from "sonner";
import { fmtCompactINR, fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$projectId/work-orders")({ component: WOPage });

const STATUSES = ["draft", "issued", "in_progress", "completed", "closed"] as const;

type Line = { id?: string; boq_item_id?: string | null; description: string; uom?: string; awarded_qty: number; awarded_rate: number; executed_qty: number };

function WOPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const { data: wos = [], isLoading } = useQuery({
    queryKey: ["wos", projectId],
    queryFn: async () => (await supabase.from("work_orders").select("*,vendors:subcontractor_id(name)").eq("project_id", projectId).order("created_at", { ascending: false })).data ?? [],
  });
  const { data: subs = [] } = useQuery({
    queryKey: ["wo-subs"],
    queryFn: async () => (await supabase.from("vendors").select("id,name,default_retention_pct").eq("is_subcontractor", true).order("name")).data ?? [],
  });
  const { data: boqItems = [] } = useQuery({
    queryKey: ["boq-items", projectId],
    queryFn: async () => {
      const { data: proj } = await supabase.from("projects").select("tender_id").eq("id", projectId).maybeSingle();
      if (!proj?.tender_id) return [];
      const { data: boqs } = await supabase.from("boqs").select("id").eq("tender_id", proj.tender_id);
      const ids = (boqs ?? []).map((b) => b.id);
      if (!ids.length) return [];
      return (await supabase.from("boq_items").select("*").in("boq_id", ids)).data ?? [];
    },
  });

  async function openEdit(wo: any) {
    setEdit(wo);
    const { data: ls } = await supabase.from("work_order_lines").select("*").eq("wo_id", wo.id).order("sort_order");
    setLines((ls ?? []) as Line[]);
    setOpen(true);
  }

  function openNew() {
    setEdit({ wo_no: `WO-${Date.now().toString().slice(-6)}`, project_id: projectId, status: "draft", value: 0, retention_pct: 5, advance_amount: 0, advance_recovered: 0 });
    setLines([]);
    setOpen(true);
  }

  function pullFromBoq() {
    const newLines: Line[] = (boqItems as any[]).map((b) => ({
      boq_item_id: b.id,
      description: b.description,
      uom: b.uom,
      awarded_qty: Number(b.quantity ?? 0),
      awarded_rate: Number(b.unit_rate ?? 0),
      executed_qty: 0,
    }));
    setLines([...lines, ...newLines]);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.wo_no?.trim()) throw new Error("WO # is required");
      const cleanLines = lines.filter((l) => l.description.trim());
      if (!cleanLines.length) throw new Error("Add at least one line item");
      const overExec = cleanLines.find((l) => Number(l.executed_qty) > Number(l.awarded_qty));
      if (overExec) throw new Error(`Executed qty exceeds awarded for "${overExec.description}"`);
      if (edit.start_date && edit.end_date && edit.start_date > edit.end_date) {
        throw new Error("End date must be after start date");
      }
      const total = cleanLines.reduce((s, l) => s + Number(l.awarded_qty) * Number(l.awarded_rate), 0);
      const payload = { ...edit, project_id: projectId, value: total, subcontractor_id: edit.subcontractor_id || null, retention_pct: Number(edit.retention_pct ?? 5), advance_amount: Number(edit.advance_amount ?? 0), advance_recovered: Number(edit.advance_recovered ?? 0) };
      let id = edit.id;
      if (id) {
        const { error } = await supabase.from("work_orders").update(payload).eq("id", id);
        if (error) throw error;
        await supabase.from("work_order_lines").delete().eq("wo_id", id);
      } else {
        const { data, error } = await supabase.from("work_orders").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const lineRows = cleanLines.map((l, i) => ({
        wo_id: id,
        boq_item_id: l.boq_item_id ?? null,
        description: l.description,
        uom: l.uom ?? null,
        awarded_qty: Number(l.awarded_qty),
        awarded_rate: Number(l.awarded_rate),
        executed_qty: Number(l.executed_qty),
        sort_order: i,
      }));
      if (lineRows.length) {
        const { error } = await supabase.from("work_order_lines").insert(lineRows);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Work order saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["wos", projectId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const totalValue = lines.reduce((s, l) => s + Number(l.awarded_qty) * Number(l.awarded_rate), 0);
  const executedValue = lines.reduce((s, l) => s + Number(l.executed_qty) * Number(l.awarded_rate), 0);
  const execPct = totalValue > 0 ? (executedValue / totalValue) * 100 : 0;

  const summary = useMemo(() => {
    const list = wos as any[];
    const totalAwarded = list.reduce((s, w) => s + Number(w.value || 0), 0);
    const open = list.filter((w) => !["completed", "closed"].includes(w.status)).length;
    return { count: list.length, open, totalAwarded };
  }, [wos]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Total WOs: <span className="font-semibold text-foreground">{summary.count}</span></span>
          <span className="text-muted-foreground">Open: <span className="font-semibold text-foreground">{summary.open}</span></span>
          <span className="text-muted-foreground">Awarded value: <span className="font-semibold text-foreground">{fmtCompactINR(summary.totalAwarded)}</span></span>
        </div>
        <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New Work Order</Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading work orders…
        </div>
      ) : (
        <div className="grid gap-2">
          {(wos as any[]).map((w) => (
            <Card key={w.id} className="cursor-pointer hover:bg-accent/30 transition-colors" onClick={() => openEdit(w)}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm">{w.wo_no}</span>
                    <Badge
                      variant={w.status === "completed" || w.status === "closed" ? "default" : w.status === "in_progress" ? "secondary" : "outline"}
                      className="capitalize"
                    >
                      {w.status?.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-sm text-muted-foreground truncate">{w.scope || "—"} · {w.contractor || "—"}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold">{fmtINR(w.value)}</div>
                  <div className="text-xs text-muted-foreground">{w.start_date || "—"} → {w.end_date || "—"}</div>
                </div>
              </CardContent>
            </Card>
          ))}
          {!wos.length && (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-50" />
              <div className="text-sm">No work orders yet</div>
              <div className="text-xs mt-1">Create one to track awarded vs executed quantities</div>
            </div>
          )}
        </div>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Edit" : "New"} Work Order</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>WO #</Label><Input value={edit.wo_no ?? ""} onChange={(e) => setEdit({ ...edit, wo_no: e.target.value })} /></div>
                  <div>
                    <Label>Subcontractor</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={edit.subcontractor_id ?? ""} onChange={(e) => {
                      const s = (subs as any[]).find((x) => x.id === e.target.value);
                      setEdit({ ...edit, subcontractor_id: e.target.value || null, contractor: s?.name ?? edit.contractor, retention_pct: s?.default_retention_pct ?? edit.retention_pct });
                    }}>
                      <option value="">— pick subcontractor —</option>
                      {(subs as any[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div><Label>Contractor (label)</Label><Input value={edit.contractor ?? ""} onChange={(e) => setEdit({ ...edit, contractor: e.target.value })} /></div>
                  <div><Label>Retention %</Label><Input type="number" step="0.01" value={edit.retention_pct ?? 5} onChange={(e) => setEdit({ ...edit, retention_pct: Number(e.target.value) })} /></div>
                  <div><Label>Advance (₹)</Label><Input type="number" value={edit.advance_amount ?? 0} onChange={(e) => setEdit({ ...edit, advance_amount: Number(e.target.value) })} /></div>
                  <div><Label>Advance recovered</Label><Input type="number" value={edit.advance_recovered ?? 0} onChange={(e) => setEdit({ ...edit, advance_recovered: Number(e.target.value) })} /></div>
                  <div><Label>Start Date</Label><Input type="date" value={edit.start_date ?? ""} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} /></div>
                  <div><Label>End Date</Label><Input type="date" value={edit.end_date ?? ""} onChange={(e) => setEdit({ ...edit, end_date: e.target.value })} /></div>
                  <div className="col-span-2">
                    <Label>Status</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2"><Label>Scope</Label><textarea className="w-full min-h-16 rounded-md border bg-background p-2" value={edit.scope ?? ""} onChange={(e) => setEdit({ ...edit, scope: e.target.value })} /></div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Line Items</Label>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={pullFromBoq} disabled={!boqItems.length}>
                        <ListPlus className="h-4 w-4 mr-1" /> Pull from BOQ ({boqItems.length})
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { description: "", awarded_qty: 0, awarded_rate: 0, executed_qty: 0 }])}>
                        <Plus className="h-4 w-4 mr-1" /> Add
                      </Button>
                    </div>
                  </div>
                  {lines.length > 0 && (
                    <div className="grid grid-cols-12 gap-1 text-[10px] uppercase text-muted-foreground px-1 mb-1">
                      <div className="col-span-5">Description</div>
                      <div className="col-span-1">UOM</div>
                      <div className="col-span-2">Awarded Qty</div>
                      <div className="col-span-2">Rate (₹)</div>
                      <div className="col-span-1">Done</div>
                      <div className="col-span-1 text-right">—</div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {lines.map((l, i) => {
                      const linePct = Number(l.awarded_qty) > 0
                        ? Math.min(100, (Number(l.executed_qty) / Number(l.awarded_qty)) * 100)
                        : 0;
                      const over = Number(l.executed_qty) > Number(l.awarded_qty);
                      return (
                        <div key={i} className="space-y-0.5">
                          <div className="grid grid-cols-12 gap-1 items-center text-xs">
                            <Input className="col-span-5 h-8" placeholder="Description" value={l.description} onChange={(e) => { const n = [...lines]; n[i] = { ...l, description: e.target.value }; setLines(n); }} />
                            <Input className="col-span-1 h-8" placeholder="UOM" value={l.uom ?? ""} onChange={(e) => { const n = [...lines]; n[i] = { ...l, uom: e.target.value }; setLines(n); }} />
                            <Input className="col-span-2 h-8" type="number" min={0} placeholder="Awarded Qty" value={l.awarded_qty} onChange={(e) => { const n = [...lines]; n[i] = { ...l, awarded_qty: Number(e.target.value) }; setLines(n); }} />
                            <Input className="col-span-2 h-8" type="number" min={0} placeholder="Rate" value={l.awarded_rate} onChange={(e) => { const n = [...lines]; n[i] = { ...l, awarded_rate: Number(e.target.value) }; setLines(n); }} />
                            <Input className={`col-span-1 h-8 ${over ? "border-destructive text-destructive" : ""}`} type="number" min={0} placeholder="Done" value={l.executed_qty} onChange={(e) => { const n = [...lines]; n[i] = { ...l, executed_qty: Number(e.target.value) }; setLines(n); }} />
                            <Button type="button" size="icon" variant="ghost" className="col-span-1 h-8 w-8 justify-self-end" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                          {Number(l.awarded_qty) > 0 && (
                            <div className="grid grid-cols-12 gap-1 items-center">
                              <div className="col-span-10">
                                <Progress value={linePct} className={`h-1 ${over ? "[&>div]:bg-destructive" : ""}`} />
                              </div>
                              <div className="col-span-2 text-[10px] text-muted-foreground text-right tabular-nums">
                                {linePct.toFixed(0)}%{over ? " ⚠" : ""}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {!lines.length && <div className="text-xs text-muted-foreground text-center py-6 border border-dashed rounded-md">No line items. Pull from BOQ or Add manually.</div>}
                  {lines.length > 0 && (
                    <div className="border-t mt-3 pt-3 grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <div className="text-muted-foreground">Awarded value</div>
                        <div className="font-mono font-semibold text-sm">{fmtINR(totalValue)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Executed value</div>
                        <div className="font-mono font-semibold text-sm">{fmtINR(executedValue)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Overall progress</div>
                        <div className="flex items-center gap-2">
                          <Progress value={execPct} className="h-1.5 flex-1" />
                          <span className="font-mono tabular-nums">{execPct.toFixed(0)}%</span>
                        </div>
                      </div>
                    </div>
                  )}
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
