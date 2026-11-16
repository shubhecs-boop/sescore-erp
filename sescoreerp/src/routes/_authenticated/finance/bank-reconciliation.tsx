import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Upload, Wand2, Link2, X } from "lucide-react";
import { toast } from "sonner";
import { Can } from "@/components/role-gate";

export const Route = createFileRoute("/_authenticated/finance/bank-reconciliation")({ component: BankReconPage });

const fmt = (n: number | null | undefined) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const STATUS_TONE: Record<string, string> = {
  unmatched: "bg-amber-500/15 text-amber-700",
  matched: "bg-emerald-500/15 text-emerald-700",
  ignored: "bg-slate-500/15 text-slate-700",
};

interface Bank { id: string; name: string; bank_name: string | null; }
interface Line {
  id: string; bank_account_id: string; txn_date: string; narration: string | null;
  reference: string | null; debit: number; credit: number; balance: number | null; status: string;
}

function BankReconPage() {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankId, setBankId] = useState<string>("");
  const [lines, setLines] = useState<Line[]>([]);
  const [selected, setSelected] = useState<Line | null>(null);
  const [filter, setFilter] = useState("unmatched");

  async function loadBanks() {
    const { data } = await supabase.from("bank_accounts").select("id,name,bank_name").eq("is_active", true).order("name");
    setBanks(data || []);
    if (data && data.length && !bankId) setBankId(data[0].id);
  }
  async function loadLines() {
    if (!bankId) return;
    const { data } = await supabase.from("bank_statement_lines").select("*")
      .eq("bank_account_id", bankId).order("txn_date", { ascending: false }).limit(500);
    setLines(data || []);
  }
  useEffect(() => { loadBanks(); }, []);
  useEffect(() => { loadLines(); }, [bankId]);

  const filtered = useMemo(() => filter === "all" ? lines : lines.filter((l) => l.status === filter), [lines, filter]);

  const stats = useMemo(() => {
    const total = lines.length;
    const matched = lines.filter((l) => l.status === "matched").length;
    const unmatched = lines.filter((l) => l.status === "unmatched").length;
    const credit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
    const debit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
    return { total, matched, unmatched, credit, debit };
  }, [lines]);

  async function autoMatchAll() {
    if (!bankId) return;
    const unmatched = lines.filter((l) => l.status === "unmatched");
    if (unmatched.length === 0) { toast.info("Nothing to match"); return; }

    // Pull candidate receipts and bill payments for this bank that aren't already matched
    const [{ data: receipts }, { data: payments }, { data: existing }] = await Promise.all([
      supabase.from("invoice_receipts").select("id, amount, receipt_date, reference, bank_account_id").eq("bank_account_id", bankId),
      supabase.from("bill_payments").select("id, amount, payment_date, reference, bank_account_id").eq("bank_account_id", bankId),
      supabase.from("bank_reconciliation_matches").select("invoice_receipt_id, bill_payment_id"),
    ]);
    const usedR = new Set((existing || []).map((m: any) => m.invoice_receipt_id).filter(Boolean));
    const usedP = new Set((existing || []).map((m: any) => m.bill_payment_id).filter(Boolean));

    const matches: any[] = [];
    const lineUpdates: string[] = [];

    for (const line of unmatched) {
      if (Number(line.credit) > 0) {
        // money in → invoice receipt
        const cand = (receipts || []).find((r: any) =>
          !usedR.has(r.id) &&
          Math.abs(Number(r.amount) - Number(line.credit)) < 0.01 &&
          (!r.reference || !line.reference || r.reference.trim().toLowerCase() === line.reference.trim().toLowerCase()) &&
          Math.abs(new Date(r.receipt_date).getTime() - new Date(line.txn_date).getTime()) <= 7 * 86400000,
        );
        if (cand) {
          matches.push({ statement_line_id: line.id, match_type: "invoice_receipt", invoice_receipt_id: cand.id });
          usedR.add(cand.id); lineUpdates.push(line.id);
        }
      } else if (Number(line.debit) > 0) {
        // money out → bill payment
        const cand = (payments || []).find((p: any) =>
          !usedP.has(p.id) &&
          Math.abs(Number(p.amount) - Number(line.debit)) < 0.01 &&
          (!p.reference || !line.reference || p.reference.trim().toLowerCase() === line.reference.trim().toLowerCase()) &&
          Math.abs(new Date(p.payment_date).getTime() - new Date(line.txn_date).getTime()) <= 7 * 86400000,
        );
        if (cand) {
          matches.push({ statement_line_id: line.id, match_type: "bill_payment", bill_payment_id: cand.id });
          usedP.add(cand.id); lineUpdates.push(line.id);
        }
      }
    }

    if (matches.length === 0) { toast.info("No matches found"); return; }
    const { error: mErr } = await supabase.from("bank_reconciliation_matches").insert(matches);
    if (mErr) { toast.error(mErr.message); return; }
    await supabase.from("bank_statement_lines").update({ status: "matched" }).in("id", lineUpdates);
    toast.success(`Matched ${matches.length} of ${unmatched.length}`);
    loadLines();
  }

  async function ignore(id: string) {
    const { error } = await supabase.from("bank_statement_lines").update({ status: "ignored" }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Ignored"); loadLines(); }
  }

  return (
    <ListPageShell title="Bank Reconciliation" subtitle="Import bank statements and auto-match against receipts and bill payments.">
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { l: "Lines", v: stats.total },
            { l: "Matched", v: stats.matched, tone: "text-emerald-600" },
            { l: "Unmatched", v: stats.unmatched, tone: "text-amber-600" },
            { l: "Credits", v: fmt(stats.credit), tone: "text-emerald-600" },
            { l: "Debits", v: fmt(stats.debit), tone: "text-red-600" },
          ].map((t) => (
            <Card key={t.l}><CardContent className="p-3">
              <div className="text-xs text-muted-foreground">{t.l}</div>
              <div className={`text-xl font-bold ${t.tone || ""}`}>{t.v}</div>
            </CardContent></Card>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select value={bankId} onValueChange={setBankId}>
            <SelectTrigger className="w-64"><SelectValue placeholder="Pick bank account" /></SelectTrigger>
            <SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}{b.bank_name ? ` — ${b.bank_name}` : ""}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="unmatched">Unmatched</SelectItem>
              <SelectItem value="matched">Matched</SelectItem>
              <SelectItem value="ignored">Ignored</SelectItem>
            </SelectContent>
          </Select>
          <div className="ml-auto flex gap-2">
            <Can action="indent.approve">
              <Button variant="outline" onClick={autoMatchAll} disabled={!bankId}><Wand2 className="h-4 w-4 mr-1" /> Auto-match</Button>
              <UploadButton bankId={bankId} onDone={loadLines} />
            </Can>
          </div>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Statement lines ({filtered.length})</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {filtered.length === 0 && <div className="text-sm text-muted-foreground">No lines. Upload a CSV to begin.</div>}
            {filtered.map((l) => (
              <div key={l.id} className="flex items-start gap-3 p-2 border rounded text-sm hover:bg-muted/30">
                <div className="text-xs text-muted-foreground w-20 shrink-0">{l.txn_date}</div>
                <div className="flex-1 min-w-0">
                  <div className="truncate">{l.narration || "—"}</div>
                  {l.reference && <div className="text-xs text-muted-foreground">Ref: {l.reference}</div>}
                </div>
                <div className="text-right">
                  {Number(l.credit) > 0 && <div className="font-mono text-emerald-700">+ {fmt(l.credit)}</div>}
                  {Number(l.debit) > 0 && <div className="font-mono text-red-700">− {fmt(l.debit)}</div>}
                </div>
                <Badge className={STATUS_TONE[l.status]}>{l.status}</Badge>
                {l.status === "unmatched" && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setSelected(l)}><Link2 className="h-3 w-3" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => ignore(l.id)}><X className="h-3 w-3" /></Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <ManualMatchDrawer line={selected} bankId={bankId} onClose={() => setSelected(null)} onDone={loadLines} />
      </div>
    </ListPageShell>
  );
}

function UploadButton({ bankId, onDone }: { bankId: string; onDone: () => void }) {
  async function pick() {
    if (!bankId) { toast.error("Pick a bank account first"); return; }
    const input = document.createElement("input");
    input.type = "file"; input.accept = ".csv,text/csv";
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return;
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length === 0) { toast.error("No rows parsed"); return; }
      const { data: { user } } = await supabase.auth.getUser();
      const payload = rows.map((r) => ({ ...r, bank_account_id: bankId, uploaded_by: user?.id }));
      // Insert with onConflict via .upsert to skip duplicates
      const { error, count } = await supabase.from("bank_statement_lines")
        .upsert(payload, { onConflict: "bank_account_id,txn_date,debit,credit,reference", ignoreDuplicates: true, count: "exact" } as any);
      if (error) { toast.error(error.message); return; }
      toast.success(`Imported ${count ?? rows.length} lines`);
      onDone();
    };
    input.click();
  }
  return <Button onClick={pick} disabled={!bankId}><Upload className="h-4 w-4 mr-1" /> Import CSV</Button>;
}

/**
 * Parse a bank statement CSV. Expected headers (case-insensitive):
 *   date, narration|description, reference|ref, debit|withdrawal, credit|deposit, balance
 */
function parseCSV(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const dateI = idx(["date","txn date","transaction date","value date"]);
  const narrI = idx(["narration","description","particulars","details"]);
  const refI  = idx(["reference","ref","ref no","cheque no","utr"]);
  const debI  = idx(["debit","withdrawal","withdrawal amt"]);
  const credI = idx(["credit","deposit","deposit amt"]);
  const balI  = idx(["balance","running balance"]);
  if (dateI < 0) throw new Error("CSV missing 'date' column");

  const num = (s: string) => {
    const n = Number((s || "").replace(/[, ]/g, ""));
    return isFinite(n) ? n : 0;
  };
  const parseDate = (s: string) => {
    s = (s || "").trim();
    // dd/mm/yyyy or dd-mm-yyyy → yyyy-mm-dd
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (m) {
      const [, d, mo, y] = m;
      const yr = y.length === 2 ? "20" + y : y;
      return `${yr}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return s.slice(0, 10);
  };

  return lines.slice(1).map((row) => {
    const cols = splitCsvLine(row);
    return {
      txn_date: parseDate(cols[dateI]),
      narration: narrI >= 0 ? cols[narrI] : null,
      reference: refI >= 0 ? cols[refI] || null : null,
      debit: debI >= 0 ? num(cols[debI]) : 0,
      credit: credI >= 0 ? num(cols[credI]) : 0,
      balance: balI >= 0 ? num(cols[balI]) : null,
    };
  }).filter((r) => r.txn_date && (r.debit > 0 || r.credit > 0));
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (inQ && line[i+1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
    else if (c === "," && !inQ) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

function ManualMatchDrawer({ line, bankId, onClose, onDone }: { line: Line | null; bankId: string; onClose: () => void; onDone: () => void; }) {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!line) return;
    setLoading(true);
    const isCredit = Number(line.credit) > 0;
    const amount = isCredit ? Number(line.credit) : Number(line.debit);
    (async () => {
      if (isCredit) {
        const { data } = await supabase.from("invoice_receipts")
          .select("id, amount, receipt_date, reference, receipt_no, gst_invoices(invoice_no, clients(name))")
          .gte("amount", amount * 0.95).lte("amount", amount * 1.05).limit(20);
        setCandidates((data || []).map((d: any) => ({ ...d, _kind: "invoice_receipt" })));
      } else {
        const { data } = await supabase.from("bill_payments")
          .select("id, amount, payment_date, reference, vendor_invoices(invoice_no)")
          .gte("amount", amount * 0.95).lte("amount", amount * 1.05).limit(20);
        setCandidates((data || []).map((d: any) => ({ ...d, _kind: "bill_payment" })));
      }
      setLoading(false);
    })();
  }, [line?.id]);

  async function link(c: any) {
    if (!line) return;
    const payload: any = { statement_line_id: line.id, match_type: c._kind };
    if (c._kind === "invoice_receipt") payload.invoice_receipt_id = c.id;
    else payload.bill_payment_id = c.id;
    const { error } = await supabase.from("bank_reconciliation_matches").insert(payload);
    if (error) { toast.error(error.message); return; }
    await supabase.from("bank_statement_lines").update({ status: "matched" }).eq("id", line.id);
    toast.success("Matched"); onDone(); onClose();
  }

  return (
    <Drawer open={!!line} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Manual match</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          {line && (
            <div className="p-3 border rounded bg-muted/30 text-sm">
              <div className="font-medium">{line.narration}</div>
              <div className="text-xs text-muted-foreground">{line.txn_date} · {Number(line.credit) > 0 ? "+" : "−"}{fmt(Number(line.credit) || Number(line.debit))}</div>
              {line.reference && <div className="text-xs text-muted-foreground">Ref: {line.reference}</div>}
            </div>
          )}
          <div className="text-xs uppercase text-muted-foreground">Candidates (±5% amount)</div>
          {loading && <div className="text-sm text-muted-foreground">Searching…</div>}
          {!loading && candidates.length === 0 && <div className="text-sm text-muted-foreground">No candidate entries found.</div>}
          {candidates.map((c) => (
            <div key={c.id} className="flex items-center gap-2 p-2 border rounded text-sm">
              <div className="flex-1 min-w-0">
                {c._kind === "invoice_receipt" ? (
                  <>
                    <div className="text-xs font-mono">{c.receipt_no || c.id.slice(0, 8)}</div>
                    <div className="text-xs text-muted-foreground">{c.gst_invoices?.invoice_no} · {c.gst_invoices?.clients?.name} · {c.receipt_date}</div>
                  </>
                ) : (
                  <>
                    <div className="text-xs">Bill {c.vendor_invoices?.invoice_no}</div>
                    <div className="text-xs text-muted-foreground">{c.payment_date}</div>
                  </>
                )}
                {c.reference && <div className="text-xs text-muted-foreground">Ref: {c.reference}</div>}
              </div>
              <div className="font-mono text-sm">{fmt(c.amount)}</div>
              <Button size="sm" onClick={() => link(c)}>Match</Button>
            </div>
          ))}
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
