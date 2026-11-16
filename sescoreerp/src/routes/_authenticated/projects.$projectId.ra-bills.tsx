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
import { Plus, Receipt, Wand2, Trash2, Loader2, FileText, Download } from "lucide-react";
import { toast } from "sonner";
import { fmtCompactINR, fmtINR, fmtINR2 } from "@/lib/format";
import { downloadRABillPdf } from "@/lib/ra-bill-pdf";
import { ExportMenu } from "@/components/export-menu";
import { exportRABillRegister } from "@/lib/exporters/registers";

export const Route = createFileRoute("/_authenticated/projects/$projectId/ra-bills")({ component: RABillsPage });

const STATUSES = ["draft", "submitted", "approved", "billed", "paid"] as const;

type Line = { boq_item_id?: string | null; description: string; uom?: string; cumulative_qty: number; previous_qty: number; this_qty: number; rate: number; amount: number };

function RABillsPage() {
  const { projectId } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const { data: bills = [], isLoading } = useQuery({
    queryKey: ["ra-bills", projectId],
    queryFn: async () => (await supabase.from("ra_bills").select("*").eq("project_id", projectId).order("created_at", { ascending: false })).data ?? [],
  });

  const { data: project } = useQuery({
    queryKey: ["project-min", projectId],
    queryFn: async () => (await supabase.from("projects").select("client_id, tender_id, project_code, name").eq("id", projectId).maybeSingle()).data,
  });
  const { data: companyState } = useQuery({
    queryKey: ["company-home-state"],
    queryFn: async () => {
      const { data } = await supabase.from("companies").select("gstin").eq("is_active", true).order("created_at").limit(1).maybeSingle();
      // First two chars of GSTIN are the state code
      return (data?.gstin ?? "").slice(0, 2);
    },
  });
  const COMPANY_STATE = companyState || "";

  function recomputeTotals(curLines: Line[], pct: number, mob: number) {
    const gross = curLines.reduce((s, l) => s + Number(l.amount || 0), 0);
    const retention = (gross * Number(pct || 0)) / 100;
    const net = gross - retention - Number(mob || 0);
    return { gross, retention, net };
  }

  async function autoFillFromExecution() {
    if (!project?.tender_id) { toast.error("Project has no linked tender/BOQ"); return; }
    const { data: boqs } = await supabase.from("boqs").select("id").eq("tender_id", project.tender_id);
    const boqIds = (boqs ?? []).map((b) => b.id);
    if (!boqIds.length) { toast.error("No BOQ found"); return; }
    const { data: items } = await supabase.from("boq_items").select("*").in("boq_id", boqIds);

    // sum executed_qty across WO lines per boq_item
    const { data: woLines } = await supabase.from("work_order_lines").select("boq_item_id, executed_qty").in("boq_item_id", (items ?? []).map((i) => i.id));
    const executed: Record<string, number> = {};
    (woLines ?? []).forEach((l: any) => { if (l.boq_item_id) executed[l.boq_item_id] = (executed[l.boq_item_id] ?? 0) + Number(l.executed_qty); });

    // previous billed cumulative from prior RA bills
    const { data: prevBills } = await supabase.from("ra_bills").select("id").eq("project_id", projectId).neq("id", edit?.id ?? "00000000-0000-0000-0000-000000000000");
    const prevIds = (prevBills ?? []).map((b) => b.id);
    const previous: Record<string, number> = {};
    if (prevIds.length) {
      const { data: prevLines } = await supabase.from("ra_bill_lines").select("boq_item_id, cumulative_qty").in("ra_bill_id", prevIds);
      (prevLines ?? []).forEach((l: any) => {
        if (l.boq_item_id) previous[l.boq_item_id] = Math.max(previous[l.boq_item_id] ?? 0, Number(l.cumulative_qty));
      });
    }

    const newLines: Line[] = (items ?? []).map((it: any) => {
      const cum = executed[it.id] ?? 0;
      const prev = previous[it.id] ?? 0;
      const thisQ = Math.max(0, cum - prev);
      const rate = Number(it.unit_rate ?? 0);
      return { boq_item_id: it.id, description: it.description, uom: it.uom, cumulative_qty: cum, previous_qty: prev, this_qty: thisQ, rate, amount: thisQ * rate };
    }).filter((l: Line) => l.this_qty > 0);

    setLines(newLines);
    toast.success(`Loaded ${newLines.length} line(s) with executed work`);
  }

  async function openEdit(b: any) {
    setEdit(b);
    const { data: ls } = await supabase.from("ra_bill_lines").select("*").eq("ra_bill_id", b.id).order("sort_order");
    setLines((ls ?? []) as Line[]);
    setOpen(true);
  }

  function openNew() {
    const billNo = `RA-${(bills as any[]).length + 1}`;
    setEdit({ bill_no: billNo, status: "draft", retention_pct: 5, mobilization_recovery: 0, bill_date: new Date().toISOString().slice(0, 10) });
    setLines([]);
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!edit.bill_no?.trim()) throw new Error("Bill # is required");
      if (!edit.bill_date) throw new Error("Bill date is required");
      const validLines = lines.filter((l) => l.description.trim() && Number(l.this_qty) > 0);
      if (!validLines.length) throw new Error("Add at least one line with a positive 'This Bill' quantity");
      if (Number(edit.retention_pct) < 0 || Number(edit.retention_pct) > 100) {
        throw new Error("Retention % must be between 0 and 100");
      }
      const t = recomputeTotals(lines, Number(edit.retention_pct), Number(edit.mobilization_recovery));
      const payload = {
        ...edit, project_id: projectId,
        amount: t.gross, gross_value: t.gross,
        retention_amount: t.retention, net_payable: t.net,
      };
      let id = edit.id;
      if (id) {
        const { error } = await supabase.from("ra_bills").update(payload).eq("id", id);
        if (error) throw error;
        await supabase.from("ra_bill_lines").delete().eq("ra_bill_id", id);
      } else {
        const { data, error } = await supabase.from("ra_bills").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const lineRows = lines.filter((l) => l.description.trim()).map((l, i) => ({
        ra_bill_id: id,
        boq_item_id: l.boq_item_id ?? null,
        description: l.description,
        uom: l.uom ?? null,
        cumulative_qty: Number(l.cumulative_qty),
        previous_qty: Number(l.previous_qty),
        this_qty: Number(l.this_qty),
        rate: Number(l.rate),
        amount: Number(l.this_qty) * Number(l.rate),
        sort_order: i,
      }));
      if (lineRows.length) {
        const { error } = await supabase.from("ra_bill_lines").insert(lineRows);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["ra-bills", projectId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  async function convertToInvoice(b: any) {
    if (b.status !== "approved") { toast.error("Only approved RA bills can be converted"); return; }
    if (b.invoice_id) { toast.error("Already invoiced"); return; }
    if (!project?.client_id) { toast.error("Project has no linked client"); return; }
    try {
      // Pull client (for state_code / GST mode) and RA bill lines
      const [{ data: client }, { data: raLines }] = await Promise.all([
        supabase.from("clients").select("id, state_code, gstin, name").eq("id", project.client_id).maybeSingle(),
        supabase.from("ra_bill_lines").select("*").eq("ra_bill_id", b.id).order("sort_order"),
      ]);

      const clientState = (client?.state_code ?? "").toUpperCase();
      const gstMode: "intra" | "inter" = !clientState || clientState === COMPANY_STATE ? "intra" : "inter";
      const GST_RATE = 18; // default — adjustable in invoice editor before send

      const lines = (raLines ?? []).filter((l: any) => Number(l.amount) > 0);
      if (!lines.length) { toast.error("RA bill has no billable lines"); return; }

      // Use gross line amounts as the taxable base (retention is a deduction at payment time)
      let basic = 0, cgstSum = 0, sgstSum = 0, igstSum = 0;
      const lineRows = lines.map((l: any, i: number) => {
        const taxable = Number(l.amount);
        const gst = (taxable * GST_RATE) / 100;
        const cgst = gstMode === "intra" ? gst / 2 : 0;
        const sgst = gstMode === "intra" ? gst / 2 : 0;
        const igst = gstMode === "inter" ? gst : 0;
        basic += taxable; cgstSum += cgst; sgstSum += sgst; igstSum += igst;
        return {
          line_no: i + 1,
          description: `${l.description}${l.uom ? ` (${l.this_qty} ${l.uom})` : ""}`,
          hsn_sac: null,
          qty: Number(l.this_qty),
          rate: Number(l.rate),
          gst_rate: GST_RATE,
          taxable, cgst, sgst, igst,
          total: taxable + cgst + sgst + igst,
        };
      });
      const total = basic + cgstSum + sgstSum + igstSum;

      // Yearly numbering matching the standard finance flow
      const invDate = b.bill_date || new Date().toISOString().slice(0, 10);
      const yr = new Date(invDate).getFullYear();
      const { count } = await supabase.from("gst_invoices").select("id", { count: "exact", head: true }).gte("invoice_date", `${yr}-01-01`).lte("invoice_date", `${yr}-12-31`);
      const invoiceNo = `INV-${yr}-${String((count ?? 0) + 1).padStart(4, "0")}`;

      const { data: inv, error } = await supabase.from("gst_invoices").insert({
        invoice_no: invoiceNo,
        client_id: project.client_id,
        project_id: projectId,
        invoice_date: invDate,
        basic_amount: basic,
        cgst: cgstSum, sgst: sgstSum, igst: igstSum, total,
        gst_mode: gstMode,
        place_of_supply: clientState || null,
        status: "draft",
        notes: `Auto-generated from RA bill ${b.bill_no}${project.project_code ? ` · ${project.project_code}` : ""}`,
      }).select("id").single();
      if (error) throw error;

      const { error: lErr } = await supabase
        .from("gst_invoice_lines")
        .insert(lineRows.map((r) => ({ ...r, invoice_id: inv.id })));
      if (lErr) throw lErr;

      const { error: uErr } = await supabase
        .from("ra_bills")
        .update({ invoice_id: inv.id, status: "billed" })
        .eq("id", b.id);
      if (uErr) throw uErr;

      toast.success(`Draft invoice ${invoiceNo} created (${gstMode.toUpperCase()} GST) from ${b.bill_no}`);
      qc.invalidateQueries({ queryKey: ["ra-bills", projectId] });
    } catch (e: any) {
      toast.error(e.message ?? "Failed to convert RA bill");
    }
  }

  const totals = recomputeTotals(lines, Number(edit?.retention_pct ?? 5), Number(edit?.mobilization_recovery ?? 0));

  const summary = useMemo(() => {
    const list = bills as any[];
    const grossTotal = list.reduce((s, b) => s + Number(b.gross_value || b.amount || 0), 0);
    const netTotal = list.reduce((s, b) => s + Number(b.net_payable || 0), 0);
    const retTotal = list.reduce((s, b) => s + Number(b.retention_amount || 0), 0);
    const pending = list.filter((b) => !["billed", "paid"].includes(b.status)).length;
    return { grossTotal, netTotal, retTotal, pending };
  }, [bills]);

  const statusTone = (s: string): "default" | "secondary" | "outline" | "destructive" => {
    if (s === "approved" || s === "billed" || s === "paid") return "default";
    if (s === "submitted") return "secondary";
    return "outline";
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <span className="text-muted-foreground">Bills: <span className="font-semibold text-foreground">{(bills as any[]).length}</span></span>
          <span className="text-muted-foreground">Open: <span className="font-semibold text-foreground">{summary.pending}</span></span>
          <span className="text-muted-foreground">Gross: <span className="font-semibold text-foreground">{fmtCompactINR(summary.grossTotal)}</span></span>
          <span className="text-muted-foreground">Net: <span className="font-semibold text-foreground">{fmtCompactINR(summary.netTotal)}</span></span>
          <span className="text-muted-foreground">Retention: <span className="font-semibold text-foreground">{fmtCompactINR(summary.retTotal)}</span></span>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            disabled={!(bills as any[]).length}
            onPdf={() => exportRABillRegister(bills as any[], project?.name ?? "Project", "pdf")}
            onExcel={() => exportRABillRegister(bills as any[], project?.name ?? "Project", "excel")}
          />
          <Button size="sm" onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New RA Bill</Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Loading RA bills…
        </div>
      ) : (
        <div className="grid gap-2">
          {(bills as any[]).map((b) => (
            <Card key={b.id} className="cursor-pointer hover:bg-accent/30 transition-colors" onClick={() => openEdit(b)}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm">{b.bill_no}</span>
                    <Badge variant={statusTone(b.status)} className="capitalize">{b.status}</Badge>
                    {b.invoice_id && <Badge variant="secondary"><Receipt className="h-3 w-3 mr-1" /> Invoiced</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">{b.bill_date} · {b.period_from || "—"} → {b.period_to || "—"}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right text-sm">
                    <div className="text-xs text-muted-foreground">Gross {fmtINR(b.gross_value || b.amount)}</div>
                    <div className="font-semibold tabular-nums">Net {fmtINR(b.net_payable)}</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); downloadRABillPdf(b, projectId).catch((err) => toast.error(err?.message ?? "Failed to generate PDF")); }} title="Download RA bill PDF">
                    <Download className="h-4 w-4 mr-1" /> PDF
                  </Button>
                  {!b.invoice_id && b.status === "approved" && (
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); convertToInvoice(b); }} title="Create draft GST invoice from this approved RA bill">
                      <Receipt className="h-4 w-4 mr-1" /> To Invoice
                    </Button>
                  )}
                  {!b.invoice_id && b.status !== "approved" && (
                    <span className="text-[11px] text-muted-foreground italic">Approve to invoice</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {!bills.length && (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-50" />
              <div className="text-sm">No RA bills yet</div>
              <div className="text-xs mt-1">Auto-fill the first bill from executed BOQ work</div>
            </div>
          )}
        </div>
      )}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{edit?.id ? "Edit" : "New"} RA Bill</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {edit && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Bill #</Label><Input value={edit.bill_no ?? ""} onChange={(e) => setEdit({ ...edit, bill_no: e.target.value })} /></div>
                  <div><Label>Bill Date</Label><Input type="date" value={edit.bill_date ?? ""} onChange={(e) => setEdit({ ...edit, bill_date: e.target.value })} /></div>
                  <div><Label>Period From</Label><Input type="date" value={edit.period_from ?? ""} onChange={(e) => setEdit({ ...edit, period_from: e.target.value })} /></div>
                  <div><Label>Period To</Label><Input type="date" value={edit.period_to ?? ""} onChange={(e) => setEdit({ ...edit, period_to: e.target.value })} /></div>
                  <div><Label>Retention %</Label><Input type="number" value={edit.retention_pct} onChange={(e) => setEdit({ ...edit, retention_pct: Number(e.target.value) })} /></div>
                  <div><Label>Mobilization Recovery (₹)</Label><Input type="number" value={edit.mobilization_recovery} onChange={(e) => setEdit({ ...edit, mobilization_recovery: Number(e.target.value) })} /></div>
                  <div className="col-span-2">
                    <Label>Status</Label>
                    <select className="w-full h-9 rounded-md border bg-background px-2" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Bill Lines</Label>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={autoFillFromExecution}>
                        <Wand2 className="h-4 w-4 mr-1" /> Auto-fill from executed work
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { description: "", uom: "", cumulative_qty: 0, previous_qty: 0, this_qty: 0, rate: 0, amount: 0 }])}>
                        <Plus className="h-4 w-4 mr-1" /> Add line
                      </Button>
                    </div>
                  </div>
                  {lines.length > 0 && (
                    <div className="grid grid-cols-12 gap-1 text-[10px] uppercase text-muted-foreground px-1 mb-1">
                      <div className="col-span-4">Description</div>
                      <div className="col-span-1">UOM</div>
                      <div className="col-span-2">Cum Qty</div>
                      <div className="col-span-2">Prev Billed</div>
                      <div className="col-span-1">This Bill</div>
                      <div className="col-span-1">Rate</div>
                      <div className="col-span-1 text-right">—</div>
                    </div>
                  )}
                  <div className="space-y-1">
                    {lines.map((l, i) => (
                      <div key={i} className="grid grid-cols-12 gap-1 items-center text-xs">
                        <Input className="col-span-4 h-8" placeholder="Description" value={l.description} onChange={(e) => { const n = [...lines]; n[i] = { ...l, description: e.target.value }; setLines(n); }} />
                        <Input className="col-span-1 h-8" placeholder="UOM" value={l.uom ?? ""} onChange={(e) => { const n = [...lines]; n[i] = { ...l, uom: e.target.value }; setLines(n); }} />
                        <Input className="col-span-2 h-8" type="number" placeholder="Cum Qty" value={l.cumulative_qty} onChange={(e) => { const n = [...lines]; const cum = Number(e.target.value); const thisQ = Math.max(0, cum - l.previous_qty); n[i] = { ...l, cumulative_qty: cum, this_qty: thisQ, amount: thisQ * l.rate }; setLines(n); }} />
                        <Input className="col-span-2 h-8" type="number" placeholder="Prev" value={l.previous_qty} onChange={(e) => { const n = [...lines]; const prev = Number(e.target.value); const thisQ = Math.max(0, l.cumulative_qty - prev); n[i] = { ...l, previous_qty: prev, this_qty: thisQ, amount: thisQ * l.rate }; setLines(n); }} />
                        <Input className="col-span-1 h-8" type="number" value={l.this_qty} readOnly />
                        <Input className="col-span-1 h-8" type="number" placeholder="Rate" value={l.rate} onChange={(e) => { const n = [...lines]; const r = Number(e.target.value); n[i] = { ...l, rate: r, amount: l.this_qty * r }; setLines(n); }} />
                        <Button type="button" size="icon" variant="ghost" className="col-span-1 h-8 justify-self-end" onClick={() => setLines(lines.filter((_, idx) => idx !== i))}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  {!lines.length && <div className="text-xs text-muted-foreground text-center py-4">No lines. Use Auto-fill to load executed BOQ work, or Add a line manually.</div>}
                </div>

                <div className="border-t pt-3 space-y-1 text-right text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Gross</span><span className="font-mono tabular-nums">{fmtINR2(totals.gross)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Less Retention ({edit.retention_pct || 0}%)</span><span className="font-mono tabular-nums text-amber-600">− {fmtINR2(totals.retention)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Less Mobilization Recovery</span><span className="font-mono tabular-nums text-amber-600">− {fmtINR2(Number(edit.mobilization_recovery))}</span></div>
                  <div className="flex justify-between border-t pt-2 mt-2 text-base">
                    <span className="font-semibold">Net Payable</span>
                    <span className="font-semibold tabular-nums">{fmtINR2(totals.net)}</span>
                  </div>
                </div>
              </div>
            )}
          </DrawerBody>
          <DrawerFooter>
            {edit?.id && (
              <Button variant="outline" onClick={() => downloadRABillPdf(edit, projectId).catch((err) => toast.error(err?.message ?? "Failed to generate PDF"))}>
                <Download className="h-4 w-4 mr-1" /> Download PDF
              </Button>
            )}
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
