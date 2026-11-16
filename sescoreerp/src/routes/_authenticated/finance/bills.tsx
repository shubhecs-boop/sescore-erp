import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { ListPageShell } from "@/components/module-skeleton";
import { ResponsiveTable } from "@/components/responsive-table";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { Can } from "@/components/role-gate";
import { postBillPaymentToGL } from "@/lib/gl.functions";

export const Route = createFileRoute("/_authenticated/finance/bills")({ component: BillsPage });

const fmt = (n: number | null | undefined) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function BillsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("vendor_invoices")
      .select("id, invoice_no, invoice_date, due_date, basic_amount, gst_amount, total_amount, status, vendors(name)")
      .order("invoice_date", { ascending: false }).limit(200);
    setRows((data ?? []) as any); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  return (
    <ListPageShell title="Vendor Bills" subtitle="Accounts payable — vendor invoices and payment recording.">
      <ResponsiveTable
        rows={rows} rowKey={(r) => r.id} empty={loading ? "Loading…" : "No vendor bills."}
        onRowClick={(r) => setSelectedId(r.id)}
        columns={[
          { key: "no", header: "Bill #", cell: (r) => <span className="font-mono text-xs">{r.invoice_no}</span> },
          { key: "vendor", header: "Vendor", cell: (r) => r.vendors?.name ?? "—" },
          { key: "date", header: "Date", cell: (r) => r.invoice_date, hideOnMobile: true },
          { key: "due", header: "Due", cell: (r) => r.due_date ?? "—", hideOnMobile: true },
          { key: "total", header: "Total", cell: (r) => <span className="font-mono">{fmt(r.total_amount)}</span> },
          { key: "status", header: "Status", cell: (r) => <Badge variant={r.status === "paid" ? "default" : "outline"} className="capitalize">{r.status}</Badge> },
        ]}
      />
      <BillDrawer billId={selectedId} onClose={() => setSelectedId(null)} onChanged={load} />
    </ListPageShell>
  );
}

function BillDrawer({ billId, onClose, onChanged }: { billId: string | null; onClose: () => void; onChanged: () => void; }) {
  const [bill, setBill] = useState<any>(null);
  const [pmts, setPmts] = useState<any[]>([]);
  const [amount, setAmount] = useState(0);
  const [mode, setMode] = useState("bank");
  const [refNo, setRefNo] = useState("");
  const [pdate, setPdate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [banks, setBanks] = useState<Array<{ id: string; name: string }>>([]);
  const [bankAcctId, setBankAcctId] = useState<string>("");
  const postFn = useServerFn(postBillPaymentToGL);

  useEffect(() => {
    supabase.from("bank_accounts").select("id,name").eq("is_active", true).order("name").then(({ data }) => {
      setBanks(data || []);
      if (data && data.length && !bankAcctId) setBankAcctId(data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!billId) return;
    (async () => {
      const [{ data: b }, { data: p }] = await Promise.all([
        supabase.from("vendor_invoices").select("*, vendors(name, gstin)").eq("id", billId).maybeSingle(),
        supabase.from("bill_payments").select("*").eq("bill_id", billId).order("payment_date", { ascending: false }),
      ]);
      setBill(b); setPmts(p ?? []);
      const paid = (p ?? []).reduce((s: number, x: any) => s + Number(x.amount), 0);
      const due = Number(b?.total_amount ?? 0) - paid;
      setAmount(due > 0 ? due : 0);
    })();
  }, [billId]);

  const pay = async () => {
    if (!billId || amount <= 0) return toast.error("Enter amount");
    if (mode !== "cash" && !bankAcctId) return toast.error("Select the bank account this payment was made from (or change mode to Cash)");
    setBusy(true);
    try {
      const { data: p, error } = await supabase.from("bill_payments").insert({
        bill_id: billId, amount, mode, reference: refNo || null, payment_date: pdate,
        bank_account_id: mode === "cash" ? null : bankAcctId,
      }).select("id").single();
      if (error) throw error;
      try { await postFn({ data: { payment_id: p.id } }); } catch (e: any) { toast.warning(`Saved, but GL post failed: ${e.message}`); }
      toast.success("Payment recorded");
      const { data: refresh } = await supabase.from("bill_payments").select("*").eq("bill_id", billId).order("payment_date", { ascending: false });
      setPmts(refresh ?? []);
      const { data: b } = await supabase.from("vendor_invoices").select("*, vendors(name)").eq("id", billId).maybeSingle();
      setBill(b);
      setRefNo(""); setAmount(0); onChanged();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const paid = pmts.reduce((s, x) => s + Number(x.amount), 0);

  return (
    <Sheet open={!!billId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        {bill && (
          <>
            <SheetHeader><SheetTitle className="font-mono">{bill.invoice_no}</SheetTitle></SheetHeader>
            <div className="space-y-4 mt-4">
              <Card><CardContent className="p-3 grid grid-cols-2 gap-2 text-sm">
                <div><div className="text-xs text-muted-foreground">Vendor</div><div>{bill.vendors?.name}</div></div>
                <div><div className="text-xs text-muted-foreground">Date</div><div>{bill.invoice_date}</div></div>
                <div><div className="text-xs text-muted-foreground">Total</div><div className="font-mono">{fmt(bill.total_amount)}</div></div>
                <div><div className="text-xs text-muted-foreground">Paid / Due</div><div className="font-mono">{fmt(paid)} / <span className="text-rose-700">{fmt(Number(bill.total_amount) - paid)}</span></div></div>
              </CardContent></Card>

              <Card><CardContent className="p-3 space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium"><Wallet className="h-4 w-4" /> Make payment</div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} placeholder="Amount" />
                  <Select value={mode} onValueChange={setMode}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{["bank","cash","upi","cheque","neft","rtgs","imps","card","other"].map((m) => <SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="UTR / Cheque #" />
                  <Input type="date" value={pdate} onChange={(e) => setPdate(e.target.value)} />
                </div>
                {mode !== "cash" && (
                  <Select value={bankAcctId} onValueChange={setBankAcctId}>
                    <SelectTrigger className="h-9"><SelectValue placeholder={banks.length ? "Bank account paid from" : "No active bank accounts — add one in Finance → Bank Accounts"} /></SelectTrigger>
                    <SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                <Can action="payroll.export"><Button size="sm" onClick={pay} disabled={busy}>Save & post</Button></Can>
              </CardContent></Card>

              {pmts.length > 0 && (
                <div className="rounded-lg border">
                  <div className="p-2 text-xs uppercase tracking-wider bg-muted/40">Payments</div>
                  {pmts.map((p) => (
                    <div key={p.id} className="p-2 border-t flex items-center justify-between text-sm">
                      <div>{p.payment_date} · <Badge variant="outline" className="capitalize">{p.mode}</Badge> {p.reference && <span className="text-xs text-muted-foreground ml-1">{p.reference}</span>}</div>
                      <div className="font-mono">{fmt(p.amount)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
