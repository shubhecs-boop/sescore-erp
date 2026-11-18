import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Trash2, FileSignature, Download, Send, Lock, Unlock, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { generateQuotationPDF } from "@/lib/quotation-pdf";
import { ApprovalTrail } from "@/components/approval-trail";
import { ChangeHistory } from "@/components/change-history";
import { submitForReview } from "@/lib/approvals.functions";
import { Can } from "@/components/role-gate";
import { useAuth } from "@/hooks/use-auth";
import { Upload } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { ImportDrawer } from "@/components/import/import-drawer";
import { QuoteFileImport } from "@/components/crm/quote-file-import";
import { matchClientId } from "@/components/crm/client-po-upload";
import { QUOTE_FIELDS, importQuotations, loadPastLines, type PastLine } from "@/lib/crm-import";
import { norm } from "@/lib/bulk-import";
import type { ExtractedQuote } from "@/lib/quotation-import.functions";

export const Route = createFileRoute("/_authenticated/crm/quotations")({ component: QuotationsPage });

const APPROVAL_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground border-border",
  pending_review: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  approved: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  rejected: "bg-rose-500/10 text-rose-600 border-rose-500/30",
};

const STATUSES = ["draft", "sent", "accepted", "rejected", "expired"] as const;

type Line = { id?: string; description: string; specification?: string | null; hsn_sac?: string; unit?: string | null; qty: number; rate: number; tax_rate: number; amount: number };
const blankLine = (): Line => ({ description: "", specification: "", unit: "Nos", qty: 1, rate: 0, tax_rate: 18, amount: 0 });

function QuotationsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const submitFn = useServerFn(submitForReview);
  const [importOpen, setImportOpen] = useState(false);
  const { hasRole } = useAuth();
  // Same roles the quotations / quotation_lines tables let write.
  const canWrite = hasRole(["super_admin", "admin", "tender_manager"]);

  const { data: quotes = [] } = useQuery({
    queryKey: ["quotations"],
    queryFn: async () => (await supabase.from("quotations").select("*, clients(name), leads(company)").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: clients = [] } = useQuery({ queryKey: ["clients-list"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const { data: leads = [] } = useQuery({ queryKey: ["leads-list"], queryFn: async () => (await supabase.from("leads").select("id,company").order("company")).data ?? [] });

  // Every line ever quoted, newest first: typing a known item fills its spec, HSN, unit and last rate.
  const { data: pastLines = [] } = useQuery({ queryKey: ["quotation-past-lines"], queryFn: loadPastLines, staleTime: 5 * 60_000 });
  const pastByName = useMemo(() => new Map((pastLines as PastLine[]).map((p) => [norm(p.description), p])), [pastLines]);
  function setDescription(i: number, value: string) {
    const n = [...lines];
    const cur = n[i];
    const past = pastByName.get(norm(value));
    n[i] = past && !cur.specification && !cur.hsn_sac && !Number(cur.rate)
      ? { ...cur, description: past.description, specification: past.specification ?? "", hsn_sac: past.hsn_sac ?? "", unit: past.unit ?? cur.unit, rate: past.rate, tax_rate: past.tax_rate || cur.tax_rate }
      : { ...cur, description: value };
    setLines(n);
  }
  function patchLine(i: number, patch: Partial<Line>) { const n = [...lines]; n[i] = { ...n[i], ...patch }; setLines(n); }

  function openFromExtract(q: ExtractedQuote, fileName: string) {
    const clientId = matchClientId(clients as any[], q.client_name);
    setEditing({
      quote_no: q.quote_no ?? `Q-${Date.now().toString().slice(-6)}`, title: q.title, status: "draft",
      quote_date: q.quote_date ?? new Date().toISOString().slice(0, 10), valid_until: q.valid_until, terms: q.terms,
      client_id: clientId,
      notes: [`Imported from ${fileName}`, q.client_name && !clientId ? `Client: ${q.client_name}` : null].filter(Boolean).join("\n"),
    });
    setLines(q.lines.map((l) => ({
      description: l.description, specification: l.specification ?? "", hsn_sac: l.hsn_sac ?? "", unit: l.unit ?? "Nos",
      qty: l.qty ?? 1, rate: l.rate ?? 0, tax_rate: l.tax_rate ?? 18, amount: 0,
    })));
    setOpen(true);
  }

  const totals = useMemo(() => {
    const sub = lines.reduce((s, l) => s + Number(l.qty) * Number(l.rate), 0);
    const tax = lines.reduce((s, l) => s + (Number(l.qty) * Number(l.rate) * Number(l.tax_rate)) / 100, 0);
    return { subtotal: sub, tax, total: sub + tax };
  }, [lines]);

  function openNew() {
    setEditing({ quote_no: `Q-${Date.now().toString().slice(-6)}`, status: "draft", quote_date: new Date().toISOString().slice(0, 10) });
    setLines([blankLine()]);
    setOpen(true);
  }

  async function openEdit(q: any) {
    setEditing(q);
    const { data: ls } = await supabase.from("quotation_lines").select("*").eq("quotation_id", q.id).order("sort_order");
    setLines((ls ?? []).map((l: any) => ({ ...l })));
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!editing.quote_no) throw new Error("Quote # required");
      const payload = { ...editing, subtotal: totals.subtotal, tax_amount: totals.tax, total: totals.total };
      delete payload.clients; delete payload.leads;
      let id = editing.id;
      if (id) {
        const { error } = await supabase.from("quotations").update(payload).eq("id", id);
        if (error) throw error;
        await supabase.from("quotation_lines").delete().eq("quotation_id", id);
      } else {
        const { data, error } = await supabase.from("quotations").insert(payload).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const lineRows = lines.filter((l) => l.description.trim()).map((l, i) => ({
        quotation_id: id,
        description: l.description,
        specification: l.specification?.trim() || null,
        unit: l.unit?.trim() || null,
        hsn_sac: l.hsn_sac ?? null,
        qty: Number(l.qty),
        rate: Number(l.rate),
        tax_rate: Number(l.tax_rate),
        amount: Number(l.qty) * Number(l.rate) * (1 + Number(l.tax_rate) / 100),
        sort_order: i,
      }));
      if (lineRows.length) {
        const { error } = await supabase.from("quotation_lines").insert(lineRows as any);
        if (error) throw error;
      }
    },
    onSuccess: () => { toast.success("Quotation saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["quotations"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const convert = useMutation({
    mutationFn: async (q: any) => {
      if (q.approval_status !== "approved") throw new Error("Quote must be approved before converting to a contract");
      const { error } = await supabase.from("contracts").insert({
        contract_no: `C-${Date.now().toString().slice(-6)}`,
        quotation_id: q.id,
        client_id: q.client_id,
        title: q.title ?? `Contract from ${q.quote_no}`,
        value: q.total,
        status: "draft",
      });
      if (error) throw error;
      await supabase.from("quotations").update({ status: "accepted" }).eq("id", q.id);
    },
    onSuccess: () => { toast.success("Contract created"); qc.invalidateQueries({ queryKey: ["quotations"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const submit = useMutation({
    mutationFn: async (q: any) => submitFn({ data: { entity: "quote", id: q.id } }),
    onSuccess: () => { toast.success("Submitted for review"); qc.invalidateQueries({ queryKey: ["quotations"] }); qc.invalidateQueries({ queryKey: ["approvals", "quote"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const unlock = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("quotations").update({ approval_status: "draft" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, id) => {
      toast.success("Unlocked. Edit, then re-submit for review.");
      qc.invalidateQueries({ queryKey: ["quotations"] });
      setEditing((cur: any) => (cur?.id === id ? { ...cur, approval_status: "draft" } : cur));
    },
    onError: (e: any) => toast.error(e.message),
  });

  const isLocked = editing?.approval_status === "approved";

  async function exportPdf(q: any) {
    try {
      const [linesRes, clientRes] = await Promise.all([
        supabase.from("quotation_lines").select("*").eq("quotation_id", q.id).order("sort_order"),
        q.client_id
          ? supabase.from("clients").select("name,contact_person,address,gstin,state_code,email,phone").eq("id", q.client_id).maybeSingle()
          : Promise.resolve({ data: null } as any),
      ]);
      generateQuotationPDF(q, (linesRes.data ?? []) as any, (clientRes as any).data ?? null);
    } catch (e: any) {
      toast.error(e.message ?? "Failed to export PDF");
    }
  }

  return (
    <div>
      <PageHeader title="Quotations" subtitle="Customer quotes and proposals" action={<div className="flex flex-wrap gap-2">
        {canWrite && <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4 mr-1" /> Import quotes (Excel)</Button>}
        {canWrite && <QuoteFileImport onExtracted={openFromExtract} />}
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" /> New Quote</Button>
      </div>} />

      <ImportDrawer open={importOpen} onOpenChange={(o) => { setImportOpen(o); if (!o) { qc.invalidateQueries({ queryKey: ["quotations"] }); qc.invalidateQueries({ queryKey: ["quotation-past-lines"] }); } }}
        title="Import existing quotations" templateName="quotations-import-template.xlsx" fields={QUOTE_FIELDS}
        templateRows={[
          { quote_no: "SES/Q/2025/101", description: "Cat6 UTP cable", specification: "D-Link / Polycab, 23 AWG solid copper, LSZH, 305 m box", hsn_sac: "85444999", unit: "Mtr", qty: 610, rate: 32, tax_rate: 18 },
          { quote_no: "SES/Q/2025/101", description: "Installation, testing & commissioning", specification: "Laying in existing conduit, termination, labelling, Fluke test report", hsn_sac: "998732", unit: "Job", qty: 1, rate: 18000, tax_rate: 18 },
        ]}
        description="One row per line item. Rows with the same Quote # become one quotation, so a past quote with 20 items is 20 rows. Quote numbers that already exist are skipped. Imported lines with their specifications are suggested when you type a matching item in a new quote."
        help="Export your old quotes from Excel, Tally or your previous software. Put the quote number on every row of that quote."
        onImport={importQuotations} />

      <div className="grid gap-3 mt-4">
        {(quotes as any[]).map((q) => (
          <Card key={q.id} className="cursor-pointer hover:bg-accent/30" onClick={() => openEdit(q)}>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{q.quote_no}</span>
                  <Badge variant="outline">{q.status}</Badge>
                  <Badge variant="outline" className={APPROVAL_TONE[q.approval_status ?? "draft"]}>
                    {(q.approval_status ?? "draft").replace("_", " ")}
                  </Badge>
                </div>
                <div className="text-sm text-muted-foreground">{q.title || "—"} · {q.clients?.name || q.leads?.company || "—"}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-semibold">₹{Number(q.total).toLocaleString("en-IN")}</div>
                  <div className="text-xs text-muted-foreground">{q.quote_date}</div>
                </div>
                {q.approval_status === "draft" && (
                  <Can action="quote.submit">
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); submit.mutate(q); }} disabled={submit.isPending}>
                      <Send className="h-4 w-4 mr-1" /> Submit
                    </Button>
                  </Can>
                )}
                {q.status !== "accepted" && (
                  <Button size="sm" variant="outline"
                    disabled={q.approval_status !== "approved"}
                    title={q.approval_status !== "approved" ? "Quote must be approved first" : ""}
                    onClick={(e) => { e.stopPropagation(); convert.mutate(q); }}>
                    <FileSignature className="h-4 w-4 mr-1" /> To Contract
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); exportPdf(q); }}>
                  <Download className="h-4 w-4 mr-1" /> PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {!quotes.length && <div className="text-center text-muted-foreground py-12">No quotations yet. <Link to="/crm/leads" className="underline">Start from a lead →</Link></div>}
      </div>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{editing?.id ? "Edit" : "New"} Quotation</DrawerTitle></DrawerHeader>
          <DrawerBody>
            {editing && (
              <Tabs defaultValue="details">
                <TabsList>
                  <TabsTrigger value="details">Details</TabsTrigger>
                  {editing.id && <TabsTrigger value="approvals">Approvals & History</TabsTrigger>}
                </TabsList>
                <TabsContent value="details" className="space-y-4 mt-4">
                {isLocked && (
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-3">
                    <Lock className="h-4 w-4 mt-0.5 text-emerald-700" />
                    <div className="flex-1 text-sm">
                      <p className="font-medium text-emerald-800">Approved & locked</p>
                      <p className="text-xs text-emerald-700/80">Critical fields and line items can't be edited. Unlock to edit, then re-submit for review.</p>
                    </div>
                    <Can action="quote.submit">
                      <Button size="sm" variant="outline" onClick={() => unlock.mutate(editing.id)} disabled={unlock.isPending}>
                        <Unlock className="h-4 w-4 mr-1" /> Unlock to edit
                      </Button>
                    </Can>
                  </div>
                )}
                <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Quote #</Label><Input disabled={isLocked} value={editing.quote_no ?? ""} onChange={(e) => setEditing({ ...editing, quote_no: e.target.value })} /></div>
                  <div><Label>Title</Label><Input disabled={isLocked} value={editing.title ?? ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
                  <div>
                    <Label>Client</Label>
                    <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.client_id ?? ""} onChange={(e) => setEditing({ ...editing, client_id: e.target.value || null })}>
                      <option value="">—</option>
                      {(clients as any[]).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Lead</Label>
                    <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.lead_id ?? ""} onChange={(e) => setEditing({ ...editing, lead_id: e.target.value || null })}>
                      <option value="">—</option>
                      {(leads as any[]).map((l) => <option key={l.id} value={l.id}>{l.company}</option>)}
                    </select>
                  </div>
                  <div><Label>Quote Date</Label><Input disabled={isLocked} type="date" value={editing.quote_date ?? ""} onChange={(e) => setEditing({ ...editing, quote_date: e.target.value })} /></div>
                  <div><Label>Valid Until</Label><Input disabled={isLocked} type="date" value={editing.valid_until ?? ""} onChange={(e) => setEditing({ ...editing, valid_until: e.target.value })} /></div>
                  <div>
                    <Label>Status</Label>
                    <select disabled={isLocked} className="w-full h-9 rounded-md border bg-background px-2 disabled:opacity-60" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Line Items</Label>
                    <Button type="button" size="sm" variant="outline" disabled={isLocked} onClick={() => setLines([...lines, blankLine()])}>
                      <Plus className="h-4 w-4 mr-1" /> Add Line
                    </Button>
                  </div>
                  <datalist id="quote-past-lines">
                    {(pastLines as PastLine[]).slice(0, 1000).map((p) => <option key={p.description} value={p.description} />)}
                  </datalist>
                  <div className="space-y-2">
                    {lines.map((l, i) => (
                      <div key={i} className="rounded-md border p-2 space-y-2">
                        <div className="flex gap-2 items-start">
                          <span className="text-xs text-muted-foreground pt-2.5 w-5 shrink-0 text-right">{i + 1}.</span>
                          <Input disabled={isLocked} list="quote-past-lines" placeholder="Item (type to reuse a past item)" value={l.description} onChange={(e) => setDescription(i, e.target.value)} />
                          <Button type="button" size="icon" variant="ghost" disabled={isLocked} className="shrink-0" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="Remove line">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <Textarea disabled={isLocked} rows={2} className="ml-7 w-[calc(100%-1.75rem)] text-xs" placeholder="Specification: make, model, rating, size, standard, warranty…" value={l.specification ?? ""} onChange={(e) => patchLine(i, { specification: e.target.value })} />
                        <div className="ml-7 grid grid-cols-6 gap-2">
                          <label className="col-span-2 text-[10px] text-muted-foreground">HSN/SAC<Input disabled={isLocked} className="h-8" value={l.hsn_sac ?? ""} onChange={(e) => patchLine(i, { hsn_sac: e.target.value })} /></label>
                          <label className="text-[10px] text-muted-foreground">Unit<Input disabled={isLocked} className="h-8" value={l.unit ?? ""} onChange={(e) => patchLine(i, { unit: e.target.value })} /></label>
                          <label className="text-[10px] text-muted-foreground">Qty<Input disabled={isLocked} className="h-8" type="number" value={l.qty} onChange={(e) => patchLine(i, { qty: Number(e.target.value) })} /></label>
                          <label className="text-[10px] text-muted-foreground">Rate<Input disabled={isLocked} className="h-8" type="number" value={l.rate} onChange={(e) => patchLine(i, { rate: Number(e.target.value) })} /></label>
                          <label className="text-[10px] text-muted-foreground">GST %<Input disabled={isLocked} className="h-8" type="number" value={l.tax_rate} onChange={(e) => patchLine(i, { tax_rate: Number(e.target.value) })} /></label>
                        </div>
                        <div className="ml-7 text-right text-xs text-muted-foreground">Amount ₹{(Number(l.qty) * Number(l.rate)).toLocaleString("en-IN", { maximumFractionDigits: 2 })} + GST</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-3 space-y-1 text-right text-sm">
                  <div>Subtotal: <span className="font-mono">₹{totals.subtotal.toFixed(2)}</span></div>
                  <div>Tax: <span className="font-mono">₹{totals.tax.toFixed(2)}</span></div>
                  <div className="text-lg font-semibold">Total: ₹{totals.total.toFixed(2)}</div>
                </div>

                <div><Label>Terms & Conditions</Label><textarea disabled={isLocked} className="w-full min-h-20 rounded-md border bg-background p-2 disabled:opacity-60" value={editing.terms ?? ""} onChange={(e) => setEditing({ ...editing, terms: e.target.value })} /></div>
                </div>
                </TabsContent>
                {editing.id && (
                  <TabsContent value="approvals" className="space-y-4 mt-4">
                    <ApprovalTrail entityType="quote" entityId={editing.id} />
                    <ChangeHistory entityType="quote" entityId={editing.id} />
                  </TabsContent>
                )}
              </Tabs>
            )}
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            {editing?.id && editing.approval_status === "draft" && (
              <Can action="quote.submit">
                <Button variant="outline" onClick={() => submit.mutate(editing)} disabled={submit.isPending}>
                  <Send className="h-4 w-4 mr-1" /> Submit for Review
                </Button>
              </Can>
            )}
            {editing?.id && (
              <Button variant="outline" onClick={() => exportPdf({ ...editing, total: totals.total })}>
                <Download className="h-4 w-4 mr-1" /> Export PDF
              </Button>
            )}
            {isLocked ? (
              <Can action="quote.submit">
                <Button onClick={() => unlock.mutate(editing.id)} disabled={unlock.isPending}>
                  <Unlock className="h-4 w-4 mr-1" /> Unlock to edit
                </Button>
              </Can>
            ) : (
              <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
            )}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
