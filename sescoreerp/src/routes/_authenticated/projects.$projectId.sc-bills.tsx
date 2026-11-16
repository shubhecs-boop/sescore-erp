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
import { Plus, Trash2, Loader2, Receipt, ListPlus } from "lucide-react";
import { toast } from "sonner";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$projectId/sc-bills")({ component: SCBillsPage });

const STATUSES = ["submitted", "certified", "paid", "rejected"] as const;
type Line = { id?: string; wo_line_id?: string | null; description: string; uom?: string; cumulative_qty: number; previous_qty: number; this_qty: number; rate: number; amount: number };

function SCBillsPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["sc-bills", projectId],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("*,work_orders(wo_no,subcontractor_id),vendors:subcontractor_id(name)").eq("project_id", projectId).order("created_at", { ascending: false })).data ?? [],
  });

  const { data: wos = [] } = useQuery({
    queryKey: ["sc-bills-wos", projectId],
    queryFn: async () => (await supabase.from("work_orders").select("id,wo_no,subcontractor_id,retention_pct,advance_amount,advance_recovered,value,vendors:subcontractor_id(name)").eq("project_id", projectId).not("subcontractor_id", "is", null)).data ?? [],
  });

  const { data: openCharges = [] } = useQuery({
    queryKey: ["sc-bills-bc", edit?.subcontractor_id ?? edit?.wo_id],
    enabled: !!(edit && (edit.subcontractor_id || edit.wo_id)),
    queryFn: async () => {
      let q = supabase.from("sc_back_charges").select("*").eq("status", "pending").eq("project_id", projectId);
      if (edit?.subcontractor_id) q = q.eq("subcontractor_id", edit.subcontractor_id);
      return (await q).data ?? [];
    },
  });

  async function openEdit(b: any) {
    setEdit({ ...b });
    const { data: ls } = await supabase.from("sc_ra_bill_lines").select("*").eq("sc_bill_id", b.id).order("sort_order");
    setLines((ls ?? []) as Line[]);
    setOpen(true);
  }

  function openNew() {
    setEdit({
      bill_no: `SCRA-${Date.now().toString().slice(-6)}`,
      project_id: projectId,
      bill_date: new Date().toISOString().slice(0, 10),
      status: "submitted",
      retention_pct: 5,
      gst_amount: 0,
      tds_amount: 0,
      back_charge_amount: 0,
      advance_recovery: 0,
      other_deductions: 0,
    });
    setLines([]);
    setOpen(true);
  }

  async function pickWO(wo_id: string) {
    const wo = (wos as any[]).find((w) => w.id === wo_id);
    if (!wo) return;
    // load wo lines + previous bills' cumulative
    const { data: wls } = await supabase.from("work_order_lines").select("*").eq("wo_id", wo_id).order("sort_order");
    const { data: prev } = await supabase.from("sc_ra_bills").select("id,this_certified").eq("wo_id", wo_id).neq("id", edit?.id ?? "00000000-0000-0000-0000-000000000000");
    const previousCertified = (prev ?? []).reduce((s: number, b: any) => s + Number(b.this_certified || 0), 0);
    const newLines: Line[] = (wls ?? []).map((l: any) => ({
      wo_line_id: l.id,
      description: l.description,
      uom: l.uom,
      cumulative_qty: Number(l.executed_qty || 0),
      previous_qty: Number(l.executed_qty || 0),
      this_qty: 0,
      rate: Number(l.awarded_rate || 0),
      amount: 0,
    }));
    setLines(newLines);
    setEdit((e: any) => ({
      ...e,
      wo_id,
      subcontractor_id: wo.subcontractor_id,
      retention_pct: wo.retention_pct ?? e.retention_pct,
      previous_certified: previousCertified,
    }));
  }

  function setLine(i: number, patch: Partial<Line>) {
    const n = [...lines];
    const merged = { ...n[i], ...patch };
    merged.amount = Number(merged.this_qty) * Number(merged.rate);
    merged.cumulative_qty = Number(merged.previous_qty) + Number(merged.this_qty);
    n[i] = merged;
    setLines(n);
  }

  const thisCertified = useMemo(() => lines.reduce((s, l) => s + Number(l.amount || 0), 0), [lines]);
  const retentionAmt = useMemo(() => Math.round(thisCertified * Number(edit?.retention_pct ?? 0)) / 100 * 100, [thisCertified, edit]);
  const netPayable = useMemo(() => {
    if (!edit) return 0;
    return thisCertified + Number(edit.gst_amount || 0) - retentionAmt - Number(edit.back_charge_amount || 0) - Number(edit.advance_recovery || 0) - Number(edit.tds_amount || 0) - Number(edit.other_deductions || 0);
  }, [thisCertified, retentionAmt, edit]);

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.bill_no?.trim()) throw new Error("Bill # required");
      if (!edit.wo_id) throw new Error("Pick a work order");
      const cleanLines = lines.filter((l) => l.description.trim());
      if (!cleanLines.length) throw new Error("Add at least one line");

      const payload = {
        bill_no: edit.bill_no,
        wo_id: edit.wo_id,
        project_id: projectId,
        subcontractor_id: edit.subcontractor_id ?? null,
        bill_date: edit.bill_date,
        period_from: edit.period_from || null,
        period_to: edit.period_to || null,
        retention_pct: Number(edit.retention_pct || 0),
        gross_certified: thisCertified + Number(edit.previous_certified || 0),
        previous_certified: Number(edit.previous_certified || 0),
        this_certified: thisCertified,
        back_charge_amount: Number(edit.back_charge_amount || 0),
        advance_recovery: Number(edit.advance_recovery || 0),
        tds_amount: Number(edit.tds_amount || 0),
        gst_amount: Number(edit.gst_amount || 0),
        other_deductions: Number(edit.other_deductions || 0),
        status: edit.status,
        notes: edit.notes ?? null,
      };
      let id = edit.id;
      if (id) {
        const { error } = await supabase.from("sc_ra_bills").update(payload).eq("id", id);
        if (error) throw error;
        await supabase.from("sc_ra_bill_lines").delete().eq("sc_bill_id", id);
      } else {
        const { data, error } = await supabase.from("sc_ra_bills").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const lineRows = cleanLines.map((l, i) => ({
        sc_bill_id: id,
        wo_line_id: l.wo_line_id ?? null,
        description: l.description,
        uom: l.uom ?? null,
        cumulative_qty: Number(l.cumulative_qty),
        previous_qty: Number(l.previous_qty),
        this_qty: Number(l.this_qty),
        rate: Number(l.rate),
        amount: Number(l.amount),
        sort_order: i,
      }));
      if (lineRows.length) {
        const { error } = await supabase.from("sc_ra_bill_lines").insert(lineRows);
        if (error) throw error;
      }
      // roll executed_qty back to WO lines
      for (const l of cleanLines) {
        if (l.wo_line_id) {
          await supabase.from("work_order_lines").update({ executed_qty: Number(l.cumulative_qty) }).eq("id", l.wo_line_id);
        }
      }
    },
    onSuccess: () => { toast.success("RA bill saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["sc-bills", projectId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const summary = useMemo(() => {
    const list = bills as any[];
    return {
      count: list.length,
      certified: list.reduce((s, b) => s + Number(b.this_certified || 0), 0),
      retention: list.reduce((s, b) => s + Number(b.retention_amount || 0), 0),
      pending: list.filter((b) => b.status === "submitted").length,
    };
  }, [bills]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Bills: <b className="text-foreground">{summary.count}</b></span>
          <span className="text-muted-foreground">Awaiting: <b className="text-foreground">{summary.pending}</b></span>
          <span className="text-muted-foreground">Certified: <b className="text-foreground">{fmtINR(summary.certified)}</b></span>
          <span className="text-muted-foreground">Retention: <b className="text-foreground">{fmtINR(summary.retention)}</b></span>
        </div>
        <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" />New SC RA Bill</Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin mr-2" />Loading…</div>
      ) : !bills.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <Receipt className="h-8 w-8 mb-2 opacity-50" />
          <div className="text-sm">No subcontractor bills yet</div>
        </div>
      ) : (
        <div className="grid gap-2">
          {(bills as any[]).map((b) => (
            <Card key={b.id} className="cursor-pointer hover:bg-accent/30" onClick={() => openEdit(b)}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm">{b.bill_no}</span>
                    <Badge variant={b.status === "paid" ? "default" : b.status === "rejected" ? "destructive" : b.status === "certified" ? "secondary" : "outline"} className="capitalize">{b.status}</Badge>
                    <span className="text-xs text-muted-foreground">{b.work_orders?.wo_no} · {b.vendors?.name ?? "—"}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{b.bill_date} · {b.period_from ?? "—"} → {b.period_to ?? "—"}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold">{fmtINR(b.net_payable)}</div>
                  <div className="text-[10px] text-muted-foreground">cert {fmtINR(b.this_certified)} · ret {fmtINR(b.retention_amount)}</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Edit" : "New"} Subcontractor RA Bill</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div><Label>Bill #</Label><Input value={edit.bill_no} onChange={(e) => setEdit({ ...edit, bill_no: e.target.value })} /></div>
                  <div>
                    <Label>Work Order</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm" value={edit.wo_id ?? ""} onChange={(e) => pickWO(e.target.value)}>
                      <option value="">— pick WO —</option>
                      {(wos as any[]).map((w) => <option key={w.id} value={w.id}>{w.wo_no} — {w.vendors?.name ?? "—"}</option>)}
                    </select>
                  </div>
                  <div><Label>Bill date</Label><Input type="date" value={edit.bill_date ?? ""} onChange={(e) => setEdit({ ...edit, bill_date: e.target.value })} /></div>
                  <div><Label>Period from</Label><Input type="date" value={edit.period_from ?? ""} onChange={(e) => setEdit({ ...edit, period_from: e.target.value })} /></div>
                  <div><Label>Period to</Label><Input type="date" value={edit.period_to ?? ""} onChange={(e) => setEdit({ ...edit, period_to: e.target.value })} /></div>
                  <div>
                    <Label>Status</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Line items</Label>
                    <Button type="button" size="sm" variant="outline" onClick={() => edit.wo_id && pickWO(edit.wo_id)} disabled={!edit.wo_id}>
                      <ListPlus className="h-4 w-4 mr-1" />Reload from WO
                    </Button>
                  </div>
                  {lines.length > 0 && (
                    <div className="grid grid-cols-12 gap-1 text-[10px] uppercase text-muted-foreground px-1 mb-1">
                      <div className="col-span-4">Description</div>
                      <div className="col-span-1">UOM</div>
                      <div className="col-span-1">Prev</div>
                      <div className="col-span-2">This Qty</div>
                      <div className="col-span-1">Cum</div>
                      <div className="col-span-1">Rate</div>
                      <div className="col-span-1">Amount</div>
                      <div className="col-span-1"></div>
                    </div>
                  )}
                  <div className="space-y-1">
                    {lines.map((l, i) => (
                      <div key={i} className="grid grid-cols-12 gap-1 items-center text-xs">
                        <Input className="col-span-4 h-8" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
                        <Input className="col-span-1 h-8" value={l.uom ?? ""} onChange={(e) => setLine(i, { uom: e.target.value })} />
                        <Input className="col-span-1 h-8" type="number" value={l.previous_qty} onChange={(e) => setLine(i, { previous_qty: Number(e.target.value) })} />
                        <Input className="col-span-2 h-8" type="number" value={l.this_qty} onChange={(e) => setLine(i, { this_qty: Number(e.target.value) })} />
                        <Input className="col-span-1 h-8" type="number" value={l.cumulative_qty} readOnly />
                        <Input className="col-span-1 h-8" type="number" value={l.rate} onChange={(e) => setLine(i, { rate: Number(e.target.value) })} />
                        <Input className="col-span-1 h-8" type="number" value={l.amount} readOnly />
                        <Button type="button" size="icon" variant="ghost" className="col-span-1 h-8 w-8 justify-self-end" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    ))}
                  </div>
                  {!lines.length && <div className="text-xs text-muted-foreground text-center py-6 border border-dashed rounded-md">Pick a Work Order to load lines.</div>}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div><Label>Retention %</Label><Input type="number" step="0.01" value={edit.retention_pct ?? 0} onChange={(e) => setEdit({ ...edit, retention_pct: Number(e.target.value) })} /></div>
                  <div><Label>GST</Label><Input type="number" value={edit.gst_amount ?? 0} onChange={(e) => setEdit({ ...edit, gst_amount: Number(e.target.value) })} /></div>
                  <div><Label>TDS</Label><Input type="number" value={edit.tds_amount ?? 0} onChange={(e) => setEdit({ ...edit, tds_amount: Number(e.target.value) })} /></div>
                  <div><Label>Advance recovery</Label><Input type="number" value={edit.advance_recovery ?? 0} onChange={(e) => setEdit({ ...edit, advance_recovery: Number(e.target.value) })} /></div>
                  <div><Label>Back-charges</Label><Input type="number" value={edit.back_charge_amount ?? 0} onChange={(e) => setEdit({ ...edit, back_charge_amount: Number(e.target.value) })} /></div>
                  <div><Label>Other deductions</Label><Input type="number" value={edit.other_deductions ?? 0} onChange={(e) => setEdit({ ...edit, other_deductions: Number(e.target.value) })} /></div>
                  <div className="col-span-2"><Label>Notes</Label><Input value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
                </div>

                {openCharges.length > 0 && (
                  <div className="text-xs p-2 rounded-md border bg-amber-50 dark:bg-amber-950/20">
                    <b>{openCharges.length}</b> pending back-charge(s) for this subcontractor totalling{" "}
                    <b>{fmtINR((openCharges as any[]).reduce((s, c) => s + Number(c.amount || 0), 0))}</b>. Apply via the Back-charges tab and they will reduce future bills.
                  </div>
                )}

                <div className="border-t pt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <Stat label="This certified" value={fmtINR(thisCertified)} />
                  <Stat label="Retention amt" value={fmtINR(retentionAmt)} />
                  <Stat label="Total deductions" value={fmtINR(retentionAmt + Number(edit.back_charge_amount || 0) + Number(edit.advance_recovery || 0) + Number(edit.tds_amount || 0) + Number(edit.other_deductions || 0))} />
                  <Stat label="Net payable" value={fmtINR(netPayable)} highlight />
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

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className={`font-mono font-semibold ${highlight ? "text-base text-primary" : ""}`}>{value}</div>
    </div>
  );
}
