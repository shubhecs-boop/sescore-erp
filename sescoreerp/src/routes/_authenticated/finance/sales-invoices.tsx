import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { ListPageShell } from "@/components/module-skeleton";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Trash2, Send, Receipt, IndianRupee, Download, FileSignature, FileText, ArrowRightCircle } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Can } from "@/components/role-gate";
import { postSalesInvoiceToGL, postReceiptToGL } from "@/lib/gl.functions";
import { generateInvoiceIrn } from "@/lib/einvoice.functions";
import { generateInvoicePDF } from "@/lib/invoice-pdf";
import { isValidGstin, stateFromGstin, gstSupplyMode, GST_STATE_CODES } from "@/lib/gstin";

export const Route = createFileRoute("/_authenticated/finance/sales-invoices")({ component: SalesInvoicesPage });

interface InvoiceRow { id: string; invoice_no: string; invoice_date: string; due_date: string | null; total: number | null; paid_amount: number | null; status: string; gst_mode: string; doc_type: string; converted_to_invoice_id: string | null; clients?: { name: string } | null; }
interface Line { description: string; hsn_sac: string; qty: number; rate: number; gst_rate: number; }
interface TermsTemplate { id: string; name: string; doc_type: string; body: string; is_default: boolean; }
interface ClientRow { id: string; name: string; gstin: string | null; state_code: string | null; }
const fmt = (n: number | null | undefined) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function SalesInvoicesPage() {
  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const postFn = useServerFn(postSalesInvoiceToGL);
  const [postedSet, setPostedSet] = useState<Set<string>>(new Set());
  const [docFilter, setDocFilter] = useState<"all" | "tax" | "proforma">("all");

  const load = async () => {
    setLoading(true);
    const [{ data: inv }, { data: cls }, { data: posted }] = await Promise.all([
      supabase.from("gst_invoices").select("id, invoice_no, invoice_date, due_date, total, paid_amount, status, gst_mode, doc_type, converted_to_invoice_id, clients(name)").order("invoice_date", { ascending: false }).limit(200),
      supabase.from("clients").select("id, name, gstin, state_code").order("name"),
      supabase.from("journal_entries").select("source_id").eq("source", "sales_invoice"),
    ]);
    setRows((inv ?? []) as any);
    setClients((cls ?? []) as ClientRow[]);
    setPostedSet(new Set((posted ?? []).map((p: any) => p.source_id)));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const post = async (id: string) => {
    try { await postFn({ data: { invoice_id: id } }); toast.success("Posted to GL"); load(); }
    catch (e: any) { toast.error(e.message); }
  };

  const filtered = useMemo(() => docFilter === "all" ? rows : rows.filter((r) => (r.doc_type ?? "tax") === docFilter), [rows, docFilter]);
  const counts = useMemo(() => ({
    all: rows.length,
    tax: rows.filter((r) => (r.doc_type ?? "tax") === "tax").length,
    proforma: rows.filter((r) => r.doc_type === "proforma").length,
  }), [rows]);

  return (
    <ListPageShell
      title="Sales Invoices"
      subtitle="Pro-forma and GST tax invoices with HSN-wise structure, T&C, receipts and GL posting."
      action={<Can action="lead.convert"><NewInvoiceDialog clients={clients} open={open} setOpen={setOpen} onCreated={load} /></Can>}
    >
      <Tabs value={docFilter} onValueChange={(v) => setDocFilter(v as any)} className="mb-3">
        <TabsList>
          <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
          <TabsTrigger value="tax">Tax Invoices ({counts.tax})</TabsTrigger>
          <TabsTrigger value="proforma">Pro-forma ({counts.proforma})</TabsTrigger>
        </TabsList>
      </Tabs>
      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        empty={loading ? "Loading…" : "No invoices yet."}
        onRowClick={(r) => setSelectedId(r.id)}
        columns={[
          { key: "type", header: "Type", cell: (r) => r.doc_type === "proforma"
              ? <Badge variant="outline" className="border-amber-500 text-amber-700 text-[10px]"><FileText className="h-3 w-3 mr-1" />Pro-forma</Badge>
              : <Badge variant="secondary" className="text-[10px]">Tax</Badge> },
          { key: "no", header: "Invoice #", cell: (r) => <span className="font-mono text-xs">{r.invoice_no}</span> },
          { key: "client", header: "Client", cell: (r) => r.clients?.name ?? "—" },
          { key: "date", header: "Date", cell: (r) => r.invoice_date, hideOnMobile: true },
          { key: "due", header: "Due", cell: (r) => r.due_date ?? "—", hideOnMobile: true },
          { key: "mode", header: "GST", cell: (r) => <Badge variant="outline" className="uppercase text-[10px]">{r.gst_mode}</Badge>, hideOnMobile: true },
          { key: "total", header: "Total", cell: (r) => <span className="font-mono">{fmt(r.total)}</span> },
          { key: "paid", header: "Paid", cell: (r) => <span className="font-mono text-emerald-700">{fmt(r.paid_amount)}</span>, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => r.doc_type === "proforma"
              ? (r.converted_to_invoice_id ? <Badge variant="default">Converted</Badge> : <Badge variant="outline">Open</Badge>)
              : <Badge variant={r.status === "paid" ? "default" : "outline"} className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => r.doc_type === "proforma"
              ? null
              : (!postedSet.has(r.id) ? <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); post(r.id); }}><Send className="h-3 w-3 mr-1" /> Post</Button> : <Badge variant="secondary">In GL</Badge>) },
        ]}
      />
      <InvoiceDrawer invoiceId={selectedId} onClose={() => setSelectedId(null)} onChanged={load} />
    </ListPageShell>
  );
}

function NewInvoiceDialog({ clients, open, setOpen, onCreated }: { clients: ClientRow[]; open: boolean; setOpen: (b: boolean) => void; onCreated: () => void; }) {
  const [docType, setDocType] = useState<"tax" | "proforma">("tax");
  const [clientId, setClientId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [companyState, setCompanyState] = useState("KA");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [termsTplId, setTermsTplId] = useState<string>("");
  const [templates, setTemplates] = useState<TermsTemplate[]>([]);
  const [lines, setLines] = useState<Line[]>([{ description: "", hsn_sac: "", qty: 1, rate: 0, gst_rate: 18 }]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase.from("invoice_terms_templates").select("*").order("name").then(({ data }) => {
      const t = (data ?? []) as TermsTemplate[];
      setTemplates(t);
      const def = t.find((x) => x.is_default && (x.doc_type === docType || x.doc_type === "both"));
      if (def && !terms) { setTermsTplId(def.id); setTerms(def.body); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Re-suggest default template when doc type changes
  useEffect(() => {
    if (!templates.length) return;
    const def = templates.find((x) => x.is_default && (x.doc_type === docType || x.doc_type === "both"));
    if (def) { setTermsTplId(def.id); setTerms(def.body); }
  }, [docType, templates]);

  const applyTemplate = (id: string) => {
    setTermsTplId(id);
    const t = templates.find((x) => x.id === id);
    if (t) setTerms(t.body);
  };

  const client = clients.find((c) => c.id === clientId);
  const clientGstinValid = client?.gstin ? isValidGstin(client.gstin) : null;
  const clientStateInfo = stateFromGstin(client?.gstin);
  const gstinStateMismatch = !!(clientStateInfo && client?.state_code && clientStateInfo.code !== client.state_code.toUpperCase());
  const gstMode: "intra" | "inter" = useMemo(() => {
    if (!client) return "intra";
    return gstSupplyMode(
      { gstin: null, state_code: companyState },
      { gstin: client.gstin, state_code: client.state_code }
    );
  }, [client, companyState]);

  const computed = useMemo(() => {
    let basic = 0, cgst = 0, sgst = 0, igst = 0;
    for (const l of lines) {
      const taxable = Number(l.qty || 0) * Number(l.rate || 0);
      basic += taxable;
      const gst = taxable * (Number(l.gst_rate || 0) / 100);
      if (gstMode === "intra") { cgst += gst / 2; sgst += gst / 2; }
      else if (gstMode === "inter") { igst += gst; }
    }
    const total = basic + cgst + sgst + igst;
    return { basic, cgst, sgst, igst, total };
  }, [lines, gstMode]);

  // HSN-wise live summary (group by hsn + rate)
  const hsnPreview = useMemo(() => {
    const map = new Map<string, { hsn: string; rate: number; taxable: number; tax: number }>();
    for (const l of lines) {
      const hsn = (l.hsn_sac || "—").trim() || "—";
      const key = `${hsn}|${l.gst_rate}`;
      const taxable = Number(l.qty || 0) * Number(l.rate || 0);
      const tax = taxable * (Number(l.gst_rate || 0) / 100);
      const cur = map.get(key) ?? { hsn, rate: Number(l.gst_rate || 0), taxable: 0, tax: 0 };
      cur.taxable += taxable; cur.tax += tax;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate);
  }, [lines]);

  const updateLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  const addLine = () => setLines((ls) => [...ls, { description: "", hsn_sac: "", qty: 1, rate: 0, gst_rate: 18 }]);
  const removeLine = (i: number) => setLines((ls) => ls.filter((_, idx) => idx !== i));

  const submit = async () => {
    if (!clientId) return toast.error("Select a client");
    if (lines.some((l) => !l.description.trim())) return toast.error("Each line needs a description");
    if (lines.some((l) => !l.hsn_sac.trim())) return toast.error("HSN/SAC code is required on every line");
    if (docType === "tax" && client?.gstin && !isValidGstin(client.gstin)) {
      return toast.error("Client GSTIN format is invalid — fix it on the client record before raising a tax invoice.");
    }
    if (!terms.trim() || terms.trim().length < 20) return toast.error("Terms & Conditions are required (min 20 characters). Pick a template or enter your own.");
    setSaving(true);
    try {
      const yr = new Date(invoiceDate).getFullYear();
      const prefix = docType === "proforma" ? "PI" : "INV";
      const { count } = await supabase.from("gst_invoices").select("id", { count: "exact", head: true }).eq("doc_type", docType).gte("invoice_date", `${yr}-01-01`).lte("invoice_date", `${yr}-12-31`);
      const invoiceNo = `${prefix}-${yr}-${String((count ?? 0) + 1).padStart(4, "0")}`;

      const placeOfSupply = clientStateInfo?.code ?? client?.state_code ?? null;
      const { data: inv, error } = await supabase.from("gst_invoices").insert({
        invoice_no: invoiceNo, client_id: clientId, invoice_date: invoiceDate, due_date: dueDate || null,
        basic_amount: computed.basic, cgst: computed.cgst, sgst: computed.sgst, igst: computed.igst, total: computed.total,
        gst_mode: gstMode, place_of_supply: placeOfSupply, notes: notes || null, status: "draft",
        doc_type: docType, terms: terms.trim(),
      } as any).select("id").single();
      if (error) throw error;

      const lineRows = lines.map((l, i) => {
        const taxable = Number(l.qty || 0) * Number(l.rate || 0);
        const gst = taxable * (Number(l.gst_rate || 0) / 100);
        const cgst = gstMode === "intra" ? gst / 2 : 0;
        const sgst = gstMode === "intra" ? gst / 2 : 0;
        const igst = gstMode === "inter" ? gst : 0;
        return { invoice_id: inv.id, line_no: i + 1, description: l.description, hsn_sac: l.hsn_sac || null, qty: l.qty, rate: l.rate, gst_rate: l.gst_rate, taxable, cgst, sgst, igst, total: taxable + gst };
      });
      const { error: lErr } = await supabase.from("gst_invoice_lines").insert(lineRows);
      if (lErr) throw lErr;
      toast.success(`Created ${invoiceNo}`);
      setOpen(false);
      setLines([{ description: "", hsn_sac: "", qty: 1, rate: 0, gst_rate: 18 }]);
      onCreated();
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const filteredTpls = templates.filter((t) => t.doc_type === docType || t.doc_type === "both");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> New invoice</Button></DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{docType === "proforma" ? "New pro-forma invoice" : "New tax invoice"}</DialogTitle>
        </DialogHeader>

        <Tabs value={docType} onValueChange={(v) => setDocType(v as any)}>
          <TabsList>
            <TabsTrigger value="tax">Tax Invoice</TabsTrigger>
            <TabsTrigger value="proforma">Pro-forma Invoice</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid md:grid-cols-3 gap-3 mt-3">
          <div><Label>Client</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
              <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.state_code ? ` (${c.state_code})` : ""}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>{docType === "proforma" ? "Pro-forma date" : "Invoice date"}</Label><Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} /></div>
          <div><Label>{docType === "proforma" ? "Valid until" : "Due date"}</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
          <div><Label>Company state (place of business)</Label>
            <Select value={companyState} onValueChange={setCompanyState}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-72">
                {Object.entries(GST_STATE_CODES).map(([num, s]) => (
                  <SelectItem key={num} value={s.code}>{s.code} — {s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2 flex items-end gap-2 flex-wrap">
            <Badge variant={gstMode === "intra" ? "secondary" : "default"} className="uppercase">
              {gstMode === "intra" ? "Intra-state · CGST + SGST" : "Inter-state · IGST"}
            </Badge>
            {client?.gstin && (
              clientGstinValid
                ? <Badge variant="outline" className="border-emerald-500 text-emerald-700 font-mono text-[10px]">GSTIN ✓ {client.gstin}</Badge>
                : <Badge variant="outline" className="border-destructive text-destructive font-mono text-[10px]">Invalid GSTIN: {client.gstin}</Badge>
            )}
            {client && !client.gstin && docType === "tax" && (
              <Badge variant="outline" className="border-amber-500 text-amber-700">Unregistered (B2C)</Badge>
            )}
            {clientStateInfo && (
              <Badge variant="outline" className="text-[10px]">Place of supply: {clientStateInfo.code} — {clientStateInfo.name}</Badge>
            )}
            {gstinStateMismatch && (
              <Badge variant="outline" className="border-destructive text-destructive text-[10px]">⚠ GSTIN state ≠ saved state</Badge>
            )}
            {docType === "proforma" && <Badge variant="outline" className="border-amber-500 text-amber-700">Not a tax invoice</Badge>}
          </div>
        </div>

        <div className="border rounded-lg overflow-hidden mt-3">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase">
              <tr><th className="p-2 text-left">Description</th><th className="p-2">HSN/SAC *</th><th className="p-2">Qty</th><th className="p-2">Rate</th><th className="p-2">GST %</th><th className="p-2">Line total</th><th></th></tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const taxable = Number(l.qty || 0) * Number(l.rate || 0);
                const gst = taxable * (Number(l.gst_rate || 0) / 100);
                return (
                  <tr key={i} className="border-t">
                    <td className="p-1"><Input value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} /></td>
                    <td className="p-1"><Input value={l.hsn_sac} onChange={(e) => updateLine(i, { hsn_sac: e.target.value })} className="w-24" placeholder="9954" /></td>
                    <td className="p-1"><Input type="number" value={l.qty} onChange={(e) => updateLine(i, { qty: Number(e.target.value) })} className="w-20" /></td>
                    <td className="p-1"><Input type="number" value={l.rate} onChange={(e) => updateLine(i, { rate: Number(e.target.value) })} className="w-28" /></td>
                    <td className="p-1"><Input type="number" value={l.gst_rate} onChange={(e) => updateLine(i, { gst_rate: Number(e.target.value) })} className="w-16" /></td>
                    <td className="p-1 text-right font-mono">{fmt(taxable + gst)}</td>
                    <td className="p-1"><Button size="icon" variant="ghost" onClick={() => removeLine(i)}><Trash2 className="h-3 w-3" /></Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="p-2 border-t bg-muted/20 flex justify-between items-center">
            <Button size="sm" variant="outline" onClick={addLine}><Plus className="h-3 w-3 mr-1" /> Add line</Button>
            <div className="text-sm space-y-0.5 text-right">
              <div>Taxable: <span className="font-mono">{fmt(computed.basic)}</span></div>
              {gstMode === "intra" && <div>CGST + SGST: <span className="font-mono">{fmt(computed.cgst + computed.sgst)}</span></div>}
              {gstMode === "inter" && <div>IGST: <span className="font-mono">{fmt(computed.igst)}</span></div>}
              <div className="text-base font-bold">Total: <span className="font-mono">{fmt(computed.total)}</span></div>
            </div>
          </div>
        </div>

        {hsnPreview.length > 0 && (
          <div className="mt-3 border rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-muted/40 text-xs uppercase tracking-wider font-medium">HSN/SAC-wise summary</div>
            <table className="w-full text-xs">
              <thead className="bg-muted/20">
                <tr><th className="p-2 text-left">HSN/SAC</th><th className="p-2 text-right">GST%</th><th className="p-2 text-right">Taxable</th><th className="p-2 text-right">Tax</th><th className="p-2 text-right">Total</th></tr>
              </thead>
              <tbody>
                {hsnPreview.map((h, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-2 font-mono">{h.hsn}</td>
                    <td className="p-2 text-right">{h.rate}%</td>
                    <td className="p-2 text-right font-mono">{fmt(h.taxable)}</td>
                    <td className="p-2 text-right font-mono">{fmt(h.tax)}</td>
                    <td className="p-2 text-right font-mono">{fmt(h.taxable + h.tax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-sm font-semibold">Terms &amp; Conditions <span className="text-destructive">*</span></Label>
            <Select value={termsTplId} onValueChange={applyTemplate}>
              <SelectTrigger className="w-64 h-8 text-xs"><SelectValue placeholder="Pick a template…" /></SelectTrigger>
              <SelectContent>
                {filteredTpls.length === 0 && <div className="px-2 py-1.5 text-xs text-muted-foreground">No templates</div>}
                {filteredTpls.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.is_default ? " (default)" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="Pick a template above or type your own terms & conditions (min 20 characters)…"
            rows={5}
            className={terms.trim().length > 0 && terms.trim().length < 20 ? "border-destructive" : ""}
          />
          <div className="text-xs text-muted-foreground flex justify-between">
            <span>{terms.trim().length} / min 20 characters</span>
            {terms.trim().length >= 20 && <span className="text-emerald-700">✓ Valid</span>}
          </div>
        </div>

        <Textarea placeholder="Internal notes / narration (optional)…" value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-2" rows={2} />
        <DialogFooter><Button onClick={submit} disabled={saving}>{saving ? "Saving…" : (docType === "proforma" ? "Create pro-forma" : "Create tax invoice")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceDrawer({ invoiceId, onClose, onChanged }: { invoiceId: string | null; onClose: () => void; onChanged: () => void; }) {
  const [inv, setInv] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [amount, setAmount] = useState<number>(0);
  const [mode, setMode] = useState("bank");
  const [refNo, setRefNo] = useState("");
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [banks, setBanks] = useState<Array<{ id: string; name: string }>>([]);
  const [bankAcctId, setBankAcctId] = useState<string>("");
  const postRcp = useServerFn(postReceiptToGL);
  const irnFn = useServerFn(generateInvoiceIrn);
  const [busyIrn, setBusyIrn] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertDate, setConvertDate] = useState(new Date().toISOString().slice(0, 10));
  const [convertedRef, setConvertedRef] = useState<{ id: string; invoice_no: string } | null>(null);

  useEffect(() => {
    supabase.from("bank_accounts").select("id,name").eq("is_active", true).order("name").then(({ data }) => {
      setBanks(data || []);
      if (data && data.length && !bankAcctId) setBankAcctId(data[0].id);
    });
  }, []);

  const refreshInv = async () => {
    if (!invoiceId) return;
    const { data: i } = await supabase.from("gst_invoices").select("*, clients(name, gstin, state_code)").eq("id", invoiceId).maybeSingle();
    setInv(i);
  };

  const downloadPdf = () => {
    if (!inv) return;
    generateInvoicePDF(inv, lines as any);
  };

  const generateIrn = async () => {
    if (!invoiceId) return;
    setBusyIrn(true);
    try {
      await irnFn({ data: { invoice_id: invoiceId } });
      toast.success("IRN generated");
      await refreshInv();
      onChanged();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusyIrn(false); }
  };

  const convertToTax = async () => {
    if (!invoiceId || !inv) return;
    if (inv.converted_to_invoice_id) return toast.error("Already converted");
    if (inv.clients?.gstin && !isValidGstin(inv.clients.gstin)) {
      return toast.error("Client GSTIN is invalid — fix it before converting to a tax invoice.");
    }
    setBusy(true);
    try {
      const yr = new Date(convertDate).getFullYear();
      const { count } = await supabase.from("gst_invoices").select("id", { count: "exact", head: true }).eq("doc_type", "tax").gte("invoice_date", `${yr}-01-01`).lte("invoice_date", `${yr}-12-31`);
      const newNo = `INV-${yr}-${String((count ?? 0) + 1).padStart(4, "0")}`;
      const { data: created, error } = await supabase.from("gst_invoices").insert({
        invoice_no: newNo, client_id: inv.client_id, project_id: inv.project_id,
        invoice_date: convertDate,
        basic_amount: inv.basic_amount, cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst, total: inv.total,
        gst_mode: inv.gst_mode, place_of_supply: inv.place_of_supply,
        notes: [inv.notes, `Converted from pro-forma ${inv.invoice_no}`].filter(Boolean).join("\n"),
        doc_type: "tax", terms: inv.terms, status: "draft",
      } as any).select("id, invoice_no").single();
      if (error) throw error;
      const newLines = (lines as any[]).map((l) => ({
        invoice_id: created.id, line_no: l.line_no, description: l.description, hsn_sac: l.hsn_sac,
        qty: l.qty, rate: l.rate, gst_rate: l.gst_rate, taxable: l.taxable, cgst: l.cgst, sgst: l.sgst, igst: l.igst, total: l.total,
      }));
      await supabase.from("gst_invoice_lines").insert(newLines);
      await supabase.from("gst_invoices").update({ converted_to_invoice_id: created.id, status: "converted" } as any).eq("id", invoiceId);
      setConvertedRef({ id: created.id, invoice_no: created.invoice_no });
      setConvertOpen(false);
      toast.success(`Converted to ${newNo}`);
      await refreshInv();
      onChanged();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (!invoiceId) { setInv(null); setConvertedRef(null); return; }
    (async () => {
      const [{ data: i }, { data: l }, { data: r }] = await Promise.all([
        supabase.from("gst_invoices").select("*, clients(name, gstin, state_code)").eq("id", invoiceId).maybeSingle(),
        supabase.from("gst_invoice_lines").select("*").eq("invoice_id", invoiceId).order("line_no"),
        supabase.from("invoice_receipts").select("*").eq("invoice_id", invoiceId).order("receipt_date", { ascending: false }),
      ]);
      setInv(i); setLines(l ?? []); setReceipts(r ?? []);
      const due = Number(i?.total ?? 0) - Number(i?.paid_amount ?? 0);
      setAmount(due > 0 ? due : 0);
      if (i?.converted_to_invoice_id) {
        const { data: ref } = await supabase.from("gst_invoices").select("id, invoice_no").eq("id", i.converted_to_invoice_id).maybeSingle();
        setConvertedRef(ref ?? null);
      } else {
        setConvertedRef(null);
      }
    })();
  }, [invoiceId]);

  const addReceipt = async () => {
    if (!invoiceId || amount <= 0) return toast.error("Enter amount");
    if (mode !== "cash" && !bankAcctId) return toast.error("Select the bank account this receipt was deposited into (or change mode to Cash)");
    setBusy(true);
    try {
      const { data: r, error } = await supabase.from("invoice_receipts").insert({
        invoice_id: invoiceId, amount, mode, reference: refNo || null, receipt_date: recDate,
        receipt_no: `RCP-${Date.now().toString().slice(-8)}`,
        bank_account_id: mode === "cash" ? null : bankAcctId,
      }).select("id").single();
      if (error) throw error;
      try { await postRcp({ data: { receipt_id: r.id } }); } catch (e: any) { toast.warning(`Saved, but GL post failed: ${e.message}`); }
      toast.success("Receipt recorded");
      const { data: refresh } = await supabase.from("invoice_receipts").select("*").eq("invoice_id", invoiceId).order("receipt_date", { ascending: false });
      setReceipts(refresh ?? []);
      const { data: i } = await supabase.from("gst_invoices").select("*, clients(name)").eq("id", invoiceId).maybeSingle();
      setInv(i);
      setRefNo(""); setAmount(0);
      onChanged();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Sheet open={!!invoiceId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        {inv && (
          <>
            <SheetHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <SheetTitle className="font-mono">{inv.invoice_no}</SheetTitle>
                  {inv.doc_type === "proforma"
                    ? <Badge variant="outline" className="border-amber-500 text-amber-700"><FileText className="h-3 w-3 mr-1" />Pro-forma</Badge>
                    : <Badge variant="secondary">Tax Invoice</Badge>}
                  {inv.converted_to_invoice_id && <Badge variant="default">Converted</Badge>}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button size="sm" variant="outline" onClick={downloadPdf}><Download className="h-3 w-3 mr-1" /> PDF</Button>
                  {inv.doc_type === "proforma" && !inv.converted_to_invoice_id && (
                    <Can action="lead.convert">
                      <Button size="sm" onClick={() => { setConvertDate(new Date().toISOString().slice(0, 10)); setConvertOpen(true); }}>
                        <ArrowRightCircle className="h-3 w-3 mr-1" /> Convert to Tax
                      </Button>
                    </Can>
                  )}
                  {inv.doc_type !== "proforma" && (inv.e_invoice_irn ? (
                    <Badge variant="secondary" className="gap-1"><FileSignature className="h-3 w-3" /> IRN issued</Badge>
                  ) : (
                    <Can action="lead.convert">
                      <Button size="sm" variant="outline" onClick={generateIrn} disabled={busyIrn || inv.status === "draft"}>
                        <FileSignature className="h-3 w-3 mr-1" /> {busyIrn ? "…" : "Generate IRN"}
                      </Button>
                    </Can>
                  ))}
                </div>
              </div>
              {convertedRef && (
                <div className="mt-2 text-xs flex items-center gap-2">
                  <span className="text-muted-foreground">Tax invoice:</span>
                  <button className="font-mono text-primary underline-offset-2 hover:underline" onClick={() => { onClose(); setTimeout(() => onChanged(), 50); }}>
                    {convertedRef.invoice_no}
                  </button>
                  <span className="text-muted-foreground">— close this drawer and open from list.</span>
                </div>
              )}
              {inv.e_invoice_irn && (
                <div className="mt-2 text-xs font-mono text-muted-foreground break-all">
                  IRN: {inv.e_invoice_irn}
                  {inv.irn_ack_no && <span className="ml-2">· Ack: {inv.irn_ack_no}</span>}
                </div>
              )}
            </SheetHeader>
            <div className="space-y-4 mt-4">
              <Card><CardContent className="p-3 grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div><div className="text-xs text-muted-foreground">Client</div><div className="font-medium">{inv.clients?.name}</div></div>
                <div><div className="text-xs text-muted-foreground">GSTIN</div><div>{inv.clients?.gstin ?? "—"}</div></div>
                <div><div className="text-xs text-muted-foreground">{inv.doc_type === "proforma" ? "Pro-forma date" : "Invoice date"}</div><div>{inv.invoice_date}</div></div>
                <div><div className="text-xs text-muted-foreground">{inv.doc_type === "proforma" ? "Valid until" : "Due"}</div><div>{inv.due_date ?? "—"}</div></div>
              </CardContent></Card>

              <div className="rounded-lg border overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs uppercase"><tr><th className="p-2 text-left">Item</th><th className="p-2">HSN</th><th className="p-2">Qty×Rate</th><th className="p-2">GST%</th><th className="p-2">Total</th></tr></thead>
                  <tbody>{lines.map((l) => <tr key={l.id} className="border-t"><td className="p-2">{l.description}</td><td className="p-2 text-xs font-mono">{l.hsn_sac ?? "—"}</td><td className="p-2 text-xs">{l.qty} × {fmt(l.rate)}</td><td className="p-2 text-xs">{l.gst_rate}%</td><td className="p-2 text-right font-mono">{fmt(l.total)}</td></tr>)}</tbody>
                </table>
                <div className="p-2 border-t bg-muted/20 flex justify-end gap-6 text-sm flex-wrap">
                  <div>Taxable: <span className="font-mono">{fmt(inv.basic_amount)}</span></div>
                  <div>Tax: <span className="font-mono">{fmt(Number(inv.cgst) + Number(inv.sgst) + Number(inv.igst))}</span></div>
                  <div className="font-bold">Total: <span className="font-mono">{fmt(inv.total)}</span></div>
                  {inv.doc_type !== "proforma" && <>
                    <div>Paid: <span className="font-mono text-emerald-700">{fmt(inv.paid_amount)}</span></div>
                    <div>Due: <span className="font-mono text-rose-700">{fmt(Number(inv.total) - Number(inv.paid_amount))}</span></div>
                  </>}
                </div>
              </div>

              {/* HSN-wise summary */}
              {(() => {
                const map = new Map<string, { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }>();
                for (const l of lines as any[]) {
                  const hsn = (l.hsn_sac || "—").toString().trim() || "—";
                  const key = `${hsn}|${l.gst_rate}`;
                  const cur = map.get(key) ?? { hsn, rate: Number(l.gst_rate || 0), taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
                  cur.taxable += Number(l.taxable || 0);
                  cur.cgst += Number(l.cgst || 0); cur.sgst += Number(l.sgst || 0); cur.igst += Number(l.igst || 0);
                  cur.total += Number(l.total || 0);
                  map.set(key, cur);
                }
                const rows = Array.from(map.values()).sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate);
                if (rows.length === 0) return null;
                const isIntra = inv.gst_mode === "intra";
                return (
                  <div className="rounded-lg border overflow-hidden">
                    <div className="px-3 py-2 bg-muted/40 text-xs uppercase tracking-wider font-medium">HSN/SAC-wise summary</div>
                    <table className="w-full text-xs">
                      <thead className="bg-muted/20"><tr>
                        <th className="p-2 text-left">HSN/SAC</th><th className="p-2 text-right">GST%</th><th className="p-2 text-right">Taxable</th>
                        {isIntra ? <><th className="p-2 text-right">CGST</th><th className="p-2 text-right">SGST</th></> : <th className="p-2 text-right">IGST</th>}
                        <th className="p-2 text-right">Total</th>
                      </tr></thead>
                      <tbody>{rows.map((h, i) => (
                        <tr key={i} className="border-t">
                          <td className="p-2 font-mono">{h.hsn}</td><td className="p-2 text-right">{h.rate}%</td>
                          <td className="p-2 text-right font-mono">{fmt(h.taxable)}</td>
                          {isIntra ? <><td className="p-2 text-right font-mono">{fmt(h.cgst)}</td><td className="p-2 text-right font-mono">{fmt(h.sgst)}</td></> : <td className="p-2 text-right font-mono">{fmt(h.igst)}</td>}
                          <td className="p-2 text-right font-mono">{fmt(h.total)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                );
              })()}

              {inv.terms && (
                <Card><CardContent className="p-3">
                  <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-1">Terms &amp; Conditions</div>
                  <pre className="text-xs whitespace-pre-wrap font-sans leading-relaxed">{inv.terms}</pre>
                </CardContent></Card>
              )}

              {inv.doc_type !== "proforma" && (
                <>
                  <Card><CardContent className="p-3 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium"><Receipt className="h-4 w-4" /> Record receipt</div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} placeholder="Amount" />
                      <Select value={mode} onValueChange={setMode}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{["bank","cash","upi","cheque","neft","rtgs","imps","card","other"].map((m) => <SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>)}</SelectContent>
                      </Select>
                      <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="UTR / Cheque #" />
                      <Input type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} />
                    </div>
                    {mode !== "cash" && (
                      <Select value={bankAcctId} onValueChange={setBankAcctId}>
                        <SelectTrigger className="h-9"><SelectValue placeholder={banks.length ? "Bank account deposited into" : "No active bank accounts — add one in Finance → Bank Accounts"} /></SelectTrigger>
                        <SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
                      </Select>
                    )}
                    <Can action="lead.convert"><Button size="sm" onClick={addReceipt} disabled={busy}><IndianRupee className="h-3 w-3 mr-1" /> Save & post</Button></Can>
                  </CardContent></Card>

                  {receipts.length > 0 && (
                    <div className="rounded-lg border">
                      <div className="p-2 text-xs uppercase tracking-wider bg-muted/40">Receipts</div>
                      {receipts.map((r) => (
                        <div key={r.id} className="p-2 border-t flex items-center justify-between text-sm">
                          <div><span className="font-mono text-xs">{r.receipt_no}</span> · {r.receipt_date} · <Badge variant="outline" className="capitalize">{r.mode}</Badge> {r.reference && <span className="text-xs text-muted-foreground ml-1">{r.reference}</span>}</div>
                          <div className="font-mono text-emerald-700">{fmt(r.amount)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ArrowRightCircle className="h-4 w-4" /> Convert pro-forma to tax invoice</DialogTitle>
          </DialogHeader>
          {inv && (
            <div className="space-y-3 text-sm">
              <Card><CardContent className="p-3 grid grid-cols-2 gap-2 text-xs">
                <div><div className="text-muted-foreground">From</div><div className="font-mono">{inv.invoice_no}</div></div>
                <div><div className="text-muted-foreground">Client</div><div>{inv.clients?.name}</div></div>
                <div><div className="text-muted-foreground">GSTIN</div>
                  <div className="font-mono text-xs">{inv.clients?.gstin ?? "—"}{inv.clients?.gstin && !isValidGstin(inv.clients.gstin) && <span className="text-destructive ml-1">(invalid)</span>}</div>
                </div>
                <div><div className="text-muted-foreground">Total</div><div className="font-mono">{fmt(inv.total)}</div></div>
              </CardContent></Card>
              <div>
                <Label>Tax invoice date</Label>
                <Input type="date" value={convertDate} onChange={(e) => setConvertDate(e.target.value)} />
              </div>
              <p className="text-xs text-muted-foreground">
                A new tax invoice will be issued with a fresh INV-{new Date(convertDate).getFullYear()}-NNNN number.
                Lines, HSN codes, GST split and T&amp;C are copied. The pro-forma is marked <em>converted</em> and locked.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConvertOpen(false)}>Cancel</Button>
            <Button onClick={convertToTax} disabled={busy}>{busy ? "Converting…" : "Issue tax invoice"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
