import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

export const Route = createFileRoute("/_authenticated/finance/gst-summary")({ component: GstSummaryPage });

const fmt = (n: number) => "₹" + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function GstSummaryPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [rows, setRows] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const start = `${year}-${String(month).padStart(2, "0")}-01`;
      const endDate = new Date(year, month, 0).toISOString().slice(0, 10);
      const [{ data: out }, { data: inp }] = await Promise.all([
        supabase.from("gst_invoices").select("invoice_no, invoice_date, gst_mode, basic_amount, cgst, sgst, igst, total, clients(name, gstin, state_code)").gte("invoice_date", start).lte("invoice_date", endDate),
        supabase.from("vendor_invoices").select("invoice_no, invoice_date, basic_amount, gst_amount, total_amount, status, vendors(name)").gte("invoice_date", start).lte("invoice_date", endDate).in("status", ["posted","approved","partial","paid"]),
      ]);
      setRows(out ?? []); setBills(inp ?? []);
    })();
  }, [year, month]);

  const summary = useMemo(() => {
    const out = rows.reduce((acc, r) => {
      acc.taxable += Number(r.basic_amount ?? 0); acc.cgst += Number(r.cgst ?? 0); acc.sgst += Number(r.sgst ?? 0); acc.igst += Number(r.igst ?? 0); acc.total += Number(r.total ?? 0);
      return acc;
    }, { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
    const inputCredit = bills.reduce((s, b) => s + Number(b.gst_amount ?? 0), 0);
    return { ...out, inputCredit, payable: (out.cgst + out.sgst + out.igst) - inputCredit };
  }, [rows, bills]);

  const exportCSV = () => {
    const header = "Invoice No,Date,Customer,GSTIN,POS,Mode,Taxable,CGST,SGST,IGST,Total\n";
    const body = rows.map((r) => [r.invoice_no, r.invoice_date, r.clients?.name ?? "", r.clients?.gstin ?? "", r.clients?.state_code ?? "", r.gst_mode, r.basic_amount, r.cgst, r.sgst, r.igst, r.total].join(",")).join("\n");
    const blob = new Blob([header + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `GSTR1-${year}-${String(month).padStart(2, "0")}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <ListPageShell title="GST Summary" subtitle="GSTR-1 outline (outward) and input credit (inward) for the selected month."
      action={<Button variant="outline" size="sm" onClick={exportCSV}><Download className="h-3 w-3 mr-1" /> Export GSTR-1 CSV</Button>}>
      <div className="flex gap-3 mb-4 items-end">
        <div><Label>Year</Label><Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" /></div>
        <div><Label>Month</Label><Input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-20" /></div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
        <Stat label="Outward taxable" value={fmt(summary.taxable)} />
        <Stat label="CGST" value={fmt(summary.cgst)} />
        <Stat label="SGST" value={fmt(summary.sgst)} />
        <Stat label="IGST" value={fmt(summary.igst)} />
        <Stat label="Output GST" value={fmt(summary.cgst + summary.sgst + summary.igst)} />
        <Stat label="Input Credit" value={fmt(summary.inputCredit)} />
        <Stat label="Net Payable" value={fmt(summary.payable)} accent />
      </div>
      <Card><CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase"><tr><th className="p-2 text-left">Invoice</th><th className="p-2 text-left">Date</th><th className="p-2 text-left">Customer</th><th className="p-2 text-left">GSTIN</th><th className="p-2 text-right">Taxable</th><th className="p-2 text-right">CGST</th><th className="p-2 text-right">SGST</th><th className="p-2 text-right">IGST</th><th className="p-2 text-right">Total</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">No outward invoices for this period.</td></tr> :
              rows.map((r, i) => <tr key={i} className="border-t">
                <td className="p-2 font-mono text-xs">{r.invoice_no}</td><td className="p-2">{r.invoice_date}</td><td className="p-2">{r.clients?.name ?? "—"}</td><td className="p-2 text-xs">{r.clients?.gstin ?? "—"}</td>
                <td className="p-2 text-right font-mono">{fmt(r.basic_amount)}</td><td className="p-2 text-right font-mono">{fmt(r.cgst)}</td><td className="p-2 text-right font-mono">{fmt(r.sgst)}</td><td className="p-2 text-right font-mono">{fmt(r.igst)}</td><td className="p-2 text-right font-mono">{fmt(r.total)}</td>
              </tr>)}
          </tbody>
        </table>
      </CardContent></Card>
    </ListPageShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return <Card className={accent ? "border-primary/40 bg-primary/5" : ""}><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-base font-bold font-mono">{value}</div></CardContent></Card>;
}
