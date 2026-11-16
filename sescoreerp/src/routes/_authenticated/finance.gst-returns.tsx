import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Download, FileJson, FileSpreadsheet, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/_authenticated/finance/gst-returns")({ component: GstReturnsPage });

const fmt = (n: number) => Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round2 = (n: number) => Math.round(Number(n ?? 0) * 100) / 100;
const monthEnd = (y: number, m: number) => new Date(y, m, 0).toISOString().slice(0, 10);

interface OrgGstin { gstin: string; state_code: string; legal_name: string; }

function getOrgGstin(): OrgGstin {
  if (typeof window === "undefined") return { gstin: "", state_code: "", legal_name: "" };
  try { return JSON.parse(localStorage.getItem("org_gstin") ?? "null") ?? { gstin: "", state_code: "", legal_name: "" }; } catch { return { gstin: "", state_code: "", legal_name: "" }; }
}
function setOrgGstin(v: OrgGstin) { if (typeof window !== "undefined") localStorage.setItem("org_gstin", JSON.stringify(v)); }

function GstReturnsPage() {
  const today = new Date();
  const [tab, setTab] = useState("gstr1");
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [fyStart, setFyStart] = useState(today.getMonth() + 1 >= 4 ? today.getFullYear() : today.getFullYear() - 1);
  const [org, setOrg] = useState<OrgGstin>(getOrgGstin());

  return (
    <>
      <PageHeader title="GST Returns" subtitle="GSTR-1 (monthly outward) and GSTR-9 (annual) exports in GSTN offline-tool format" />
      <Card className="mb-4">
        <CardHeader className="pb-3"><CardTitle className="text-sm">Filer (your organization)</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div><Label>GSTIN</Label><Input value={org.gstin} onChange={(e) => { const v = { ...org, gstin: e.target.value.toUpperCase() }; setOrg(v); setOrgGstin(v); }} placeholder="22AAAAA0000A1Z5" /></div>
          <div><Label>State code (POS)</Label><Input value={org.state_code} onChange={(e) => { const v = { ...org, state_code: e.target.value }; setOrg(v); setOrgGstin(v); }} placeholder="22" /></div>
          <div><Label>Legal name</Label><Input value={org.legal_name} onChange={(e) => { const v = { ...org, legal_name: e.target.value }; setOrg(v); setOrgGstin(v); }} /></div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="gstr1">GSTR-1 (Monthly)</TabsTrigger>
          <TabsTrigger value="gstr9">GSTR-9 (Annual)</TabsTrigger>
        </TabsList>
        <TabsContent value="gstr1">
          <div className="flex items-end gap-3 mb-4">
            <div><Label>Year</Label><Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" /></div>
            <div><Label>Month</Label><Input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-24" /></div>
          </div>
          <Gstr1View year={year} month={month} org={org} />
        </TabsContent>
        <TabsContent value="gstr9">
          <div className="flex items-end gap-3 mb-4">
            <div><Label>FY Start (April)</Label><Input type="number" value={fyStart} onChange={(e) => setFyStart(Number(e.target.value))} className="w-32" /></div>
            <div className="text-sm text-muted-foreground pb-2">FY {fyStart}-{String((fyStart + 1) % 100).padStart(2, "0")} (Apr {fyStart} → Mar {fyStart + 1})</div>
          </div>
          <Gstr9View fyStart={fyStart} org={org} />
        </TabsContent>
      </Tabs>
    </>
  );
}

/* ============ GSTR-1 ============ */

interface InvRow {
  id: string; invoice_no: string; invoice_date: string; basic_amount: number; cgst: number; sgst: number; igst: number; total: number; gst_mode: string; place_of_supply: string | null; status: string;
  clients: { name: string | null; gstin: string | null; state_code: string | null } | null;
  gst_invoice_lines: { hsn_sac: string | null; description: string; qty: number; gst_rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }[];
}

function Gstr1View({ year, month, org }: { year: number; month: number; org: OrgGstin }) {
  
  const [rows, setRows] = useState<InvRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const start = `${year}-${String(month).padStart(2, "0")}-01`;
      const end = monthEnd(year, month);
      const { data } = await supabase
        .from("gst_invoices")
        .select("id, invoice_no, invoice_date, basic_amount, cgst, sgst, igst, total, gst_mode, place_of_supply, status, clients(name, gstin, state_code), gst_invoice_lines(hsn_sac, description, qty, gst_rate, taxable, cgst, sgst, igst, total)")
        .gte("invoice_date", start).lte("invoice_date", end)
        .neq("status", "draft").neq("status", "cancelled")
        .order("invoice_date");
      setRows((data ?? []) as any);
      setLoading(false);
    })();
  }, [year, month]);

  const sections = useMemo(() => buildGstr1(rows, org), [rows, org]);

  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();
    const append = (name: string, headers: string[], data: any[][]) => {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    append("b2b", ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"], sections.b2b);
    append("b2cl", ["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"], sections.b2cl);
    append("b2cs", ["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"], sections.b2cs);
    append("hsn", ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"], sections.hsn);
    append("docs", ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"], sections.docs);
    XLSX.writeFile(wb, `GSTR1_${org.gstin || "GSTIN"}_${year}${String(month).padStart(2, "0")}.xlsx`);
    toast.success("GSTR-1 workbook exported", { description: `${rows.length} invoices included.` });
  };

  const exportJson = () => {
    const payload = buildGstr1Json(rows, org, year, month);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = `GSTR1_${org.gstin || "GSTIN"}_${year}${String(month).padStart(2, "0")}.json`; a.click(); URL.revokeObjectURL(url);
  };

  const validations = validateGstr1(rows, org);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-5">
        <KPI title="Invoices" value={String(rows.length)} />
        <KPI title="B2B rows" value={String(sections.b2b.length)} />
        <KPI title="B2CL rows" value={String(sections.b2cl.length)} />
        <KPI title="B2CS rows" value={String(sections.b2cs.length)} />
        <KPI title="HSN rows" value={String(sections.hsn.length)} />
      </div>

      <div className="flex gap-2">
        <Button onClick={exportXlsx} disabled={loading || rows.length === 0}><FileSpreadsheet className="h-4 w-4 mr-1" /> Download GSTR-1 (XLSX)</Button>
        <Button variant="outline" onClick={exportJson} disabled={loading || rows.length === 0}><FileJson className="h-4 w-4 mr-1" /> Download GSTR-1 (JSON)</Button>
      </div>

      {validations.length > 0 && (
        <Card className="border-amber-500/40">
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-600" /> Validation warnings ({validations.length})</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-1">
            {validations.slice(0, 10).map((v, i) => <div key={i} className="text-muted-foreground">• {v}</div>)}
            {validations.length > 10 && <div className="text-xs text-muted-foreground">…and {validations.length - 10} more</div>}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="b2b">
        <TabsList>
          <TabsTrigger value="b2b">B2B ({sections.b2b.length})</TabsTrigger>
          <TabsTrigger value="b2cl">B2CL ({sections.b2cl.length})</TabsTrigger>
          <TabsTrigger value="b2cs">B2CS ({sections.b2cs.length})</TabsTrigger>
          <TabsTrigger value="hsn">HSN ({sections.hsn.length})</TabsTrigger>
          <TabsTrigger value="docs">Docs ({sections.docs.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="b2b"><PreviewTable headers={["GSTIN", "Receiver", "Inv #", "Date", "Inv Value", "POS", "RC", "Type", "Rate", "Taxable", "Cess"]} rows={sections.b2b.map((r) => [r[0], r[1], r[2], r[3], fmt(r[4] as number), r[5], r[6], r[8], r[10], fmt(r[11] as number), fmt(r[12] as number)])} /></TabsContent>
        <TabsContent value="b2cl"><PreviewTable headers={["Inv #", "Date", "Inv Value", "POS", "Rate", "Taxable", "Cess"]} rows={sections.b2cl.map((r) => [r[0], r[1], fmt(r[2] as number), r[3], r[5], fmt(r[6] as number), fmt(r[7] as number)])} /></TabsContent>
        <TabsContent value="b2cs"><PreviewTable headers={["Type", "POS", "Rate", "Taxable", "Cess"]} rows={sections.b2cs.map((r) => [r[0], r[1], r[3], fmt(r[4] as number), fmt(r[5] as number)])} /></TabsContent>
        <TabsContent value="hsn"><PreviewTable headers={["HSN", "Description", "UQC", "Qty", "Value", "Taxable", "IGST", "CGST", "SGST"]} rows={sections.hsn.map((r) => [r[0], r[1], r[2], r[3], fmt(r[4] as number), fmt(r[5] as number), fmt(r[6] as number), fmt(r[7] as number), fmt(r[8] as number)])} /></TabsContent>
        <TabsContent value="docs"><PreviewTable headers={["Doc Type", "From", "To", "Total", "Cancelled"]} rows={sections.docs.map((r) => r.map(String))} /></TabsContent>
      </Tabs>
    </div>
  );
}

function buildGstr1(rows: InvRow[], org: OrgGstin) {
  const orgState = org.state_code || "";
  const isInter = (clientStateCode?: string | null, mode?: string) => (mode === "inter") || (!!clientStateCode && clientStateCode !== orgState);

  const b2b: any[][] = [];
  const b2cl: any[][] = [];
  const b2csMap = new Map<string, { taxable: number; rate: number; pos: string; type: string }>();

  for (const r of rows) {
    const recipientGstin = r.clients?.gstin?.trim();
    const pos = r.place_of_supply || r.clients?.state_code || orgState;
    const inter = isInter(r.clients?.state_code, r.gst_mode);
    const groupedByRate = new Map<number, { taxable: number; cess: number }>();
    (r.gst_invoice_lines ?? []).forEach((l) => {
      const rate = Number(l.gst_rate ?? 0);
      const g = groupedByRate.get(rate) ?? { taxable: 0, cess: 0 };
      g.taxable += Number(l.taxable ?? 0);
      groupedByRate.set(rate, g);
    });
    if (groupedByRate.size === 0) {
      const fallbackRate = r.basic_amount > 0 ? round2(((r.cgst + r.sgst + r.igst) / r.basic_amount) * 100) : 0;
      groupedByRate.set(fallbackRate, { taxable: Number(r.basic_amount ?? 0), cess: 0 });
    }

    if (recipientGstin) {
      // B2B
      for (const [rate, g] of groupedByRate) {
        b2b.push([
          recipientGstin, r.clients?.name ?? "", r.invoice_no, ddmmyyyy(r.invoice_date), round2(r.total),
          pos, "N", "", "Regular", "", rate, round2(g.taxable), round2(g.cess),
        ]);
      }
    } else if (inter && Number(r.total) > 250000) {
      // B2CL
      for (const [rate, g] of groupedByRate) {
        b2cl.push([r.invoice_no, ddmmyyyy(r.invoice_date), round2(r.total), pos, "", rate, round2(g.taxable), round2(g.cess), ""]);
      }
    } else {
      // B2CS aggregated
      for (const [rate, g] of groupedByRate) {
        const type = inter ? "INTER" : "OE";
        const key = `${type}|${pos}|${rate}`;
        const prev = b2csMap.get(key) ?? { taxable: 0, rate, pos, type };
        prev.taxable += g.taxable;
        b2csMap.set(key, prev);
      }
    }
  }

  const b2cs = Array.from(b2csMap.values()).map((v) => [v.type, v.pos, "", v.rate, round2(v.taxable), 0, ""]);

  // HSN summary
  const hsnMap = new Map<string, { hsn: string; uqc: string; qty: number; value: number; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const r of rows) {
    for (const l of r.gst_invoice_lines ?? []) {
      const k = `${l.hsn_sac ?? ""}|${"NOS"}|${l.gst_rate}`;
      const v = hsnMap.get(k) ?? { hsn: l.hsn_sac ?? "", uqc: "NOS", qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      v.qty += Number(l.qty ?? 0);
      v.value += Number(l.total ?? 0);
      v.taxable += Number(l.taxable ?? 0);
      v.igst += Number(l.igst ?? 0); v.cgst += Number(l.cgst ?? 0); v.sgst += Number(l.sgst ?? 0);
      hsnMap.set(k, v);
    }
  }
  const hsn = Array.from(hsnMap.values()).map((v) => [v.hsn, "", v.uqc, round2(v.qty), round2(v.value), round2(v.taxable), round2(v.igst), round2(v.cgst), round2(v.sgst), 0]);

  // Document summary
  const issued = rows.length;
  const cancelled = 0;
  const docs: any[][] = issued > 0 ? [[
    "Invoices for outward supply",
    rows[0]?.invoice_no ?? "",
    rows[rows.length - 1]?.invoice_no ?? "",
    issued, cancelled,
  ]] : [];

  return { b2b, b2cl, b2cs, hsn, docs };
}

function buildGstr1Json(rows: InvRow[], org: OrgGstin, year: number, month: number) {
  const fp = `${String(month).padStart(2, "0")}${year}`;
  // Build b2b array per GSTN schema (simplified)
  const b2bMap = new Map<string, any>();
  for (const r of rows) {
    const g = r.clients?.gstin?.trim(); if (!g) continue;
    const pos = r.place_of_supply || r.clients?.state_code || org.state_code || "";
    const inter = (r.gst_mode === "inter") || (r.clients?.state_code && r.clients.state_code !== org.state_code);
    const itms = (r.gst_invoice_lines ?? []).map((l, i) => ({
      num: i + 1,
      itm_det: { rt: Number(l.gst_rate ?? 0), txval: round2(Number(l.taxable ?? 0)), iamt: inter ? round2(Number(l.igst ?? 0)) : 0, camt: !inter ? round2(Number(l.cgst ?? 0)) : 0, samt: !inter ? round2(Number(l.sgst ?? 0)) : 0, csamt: 0 },
    }));
    if (!b2bMap.has(g)) b2bMap.set(g, { ctin: g, inv: [] });
    b2bMap.get(g).inv.push({ inum: r.invoice_no, idt: ddmmyyyy(r.invoice_date), val: round2(Number(r.total ?? 0)), pos, rchrg: "N", inv_typ: "R", itms });
  }
  return {
    gstin: org.gstin || "", fp, gt: rows.reduce((s, r) => s + Number(r.total ?? 0), 0),
    cur_gt: rows.reduce((s, r) => s + Number(r.total ?? 0), 0),
    b2b: Array.from(b2bMap.values()),
  };
}

function ddmmyyyy(iso: string) { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; }

function validateGstr1(rows: InvRow[], org: OrgGstin): string[] {
  const out: string[] = [];
  if (!org.gstin) out.push("Filer GSTIN not set — required for GSTR-1 upload.");
  if (!org.state_code) out.push("Filer state code not set — used to determine inter/intra-state.");
  for (const r of rows) {
    if (r.clients?.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(r.clients.gstin)) out.push(`Invoice ${r.invoice_no}: client GSTIN format invalid.`);
    if (!r.place_of_supply && !r.clients?.state_code) out.push(`Invoice ${r.invoice_no}: missing place-of-supply / client state code.`);
    if (!(r.gst_invoice_lines && r.gst_invoice_lines.length > 0)) out.push(`Invoice ${r.invoice_no}: no line items — HSN summary will be empty.`);
  }
  return out;
}

/* ============ GSTR-9 ============ */

function Gstr9View({ fyStart, org }: { fyStart: number; org: OrgGstin }) {
  
  const [outward, setOutward] = useState<any[]>([]);
  const [inward, setInward] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const start = `${fyStart}-04-01`;
      const end = `${fyStart + 1}-03-31`;
      const [{ data: out }, { data: inp }] = await Promise.all([
        supabase.from("gst_invoices").select("invoice_date, basic_amount, cgst, sgst, igst, total, gst_mode, status, gst_invoice_lines(gst_rate, taxable, cgst, sgst, igst)").gte("invoice_date", start).lte("invoice_date", end).neq("status", "draft").neq("status", "cancelled"),
        supabase.from("vendor_invoices").select("invoice_date, basic_amount, gst_amount, total_amount, status").gte("invoice_date", start).lte("invoice_date", end),
      ]);
      setOutward(out ?? []); setInward(inp ?? []);
      setLoading(false);
    })();
  }, [fyStart]);

  const summary = useMemo(() => buildGstr9(outward, inward), [outward, inward]);

  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();
    const meta = [["GSTIN", org.gstin || ""], ["Legal Name", org.legal_name || ""], ["Financial Year", `${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(meta), "Filer");

    const t4 = [["Nature of Supply", "Taxable Value", "Central Tax", "State/UT Tax", "Integrated Tax", "Cess"]];
    summary.table4.forEach((r) => t4.push([r.label, r.taxable, r.cgst, r.sgst, r.igst, 0] as any));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t4), "Table 4 - Outward Taxable");

    const t5 = [["Nature of Supply", "Taxable Value"], ["Exempted / Nil-rated / Non-GST outward", summary.exempt]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t5 as any), "Table 5 - Outward Exempt");

    const t6 = [["Description", "Integrated Tax", "Central Tax", "State/UT Tax", "Cess"], ["Inputs (from vendor bills)", 0, summary.itc.cgst, summary.itc.sgst, 0], ["Capital goods", 0, 0, 0, 0], ["Input services", summary.itc.igst, 0, 0, 0]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t6), "Table 6 - ITC Availed");

    const t9 = [["Description", "Tax Payable", "Tax Paid"], ["Integrated Tax", summary.outwardTotal.igst, summary.outwardTotal.igst], ["Central Tax", summary.outwardTotal.cgst, summary.outwardTotal.cgst], ["State/UT Tax", summary.outwardTotal.sgst, summary.outwardTotal.sgst]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t9), "Table 9 - Tax Paid");

    XLSX.writeFile(wb, `GSTR9_${org.gstin || "GSTIN"}_FY${fyStart}-${(fyStart + 1) % 100}.xlsx`);
    toast.success("GSTR-9 workbook exported", { description: `Aggregates from ${outward.length} outward + ${inward.length} inward invoices.` });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <KPI title="Outward invoices" value={String(outward.length)} />
        <KPI title="Outward taxable" value={`₹${fmt(summary.outwardTotal.taxable)}`} />
        <KPI title="Output tax" value={`₹${fmt(summary.outwardTotal.cgst + summary.outwardTotal.sgst + summary.outwardTotal.igst)}`} />
        <KPI title="ITC availed" value={`₹${fmt(summary.itc.cgst + summary.itc.sgst + summary.itc.igst)}`} />
      </div>

      <Button onClick={exportXlsx} disabled={loading || outward.length + inward.length === 0}><Download className="h-4 w-4 mr-1" /> Download GSTR-9 Workbook</Button>

      <Card>
        <CardHeader><CardTitle>Table 4 — Outward Taxable Supplies (by GST rate)</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Rate</TableHead><TableHead className="text-right">Taxable</TableHead><TableHead className="text-right">CGST</TableHead><TableHead className="text-right">SGST</TableHead><TableHead className="text-right">IGST</TableHead></TableRow></TableHeader>
            <TableBody>
              {summary.table4.map((r) => (
                <TableRow key={r.label}><TableCell><Badge variant="outline">{r.label}</Badge></TableCell><TableCell className="text-right">{fmt(r.taxable)}</TableCell><TableCell className="text-right">{fmt(r.cgst)}</TableCell><TableCell className="text-right">{fmt(r.sgst)}</TableCell><TableCell className="text-right">{fmt(r.igst)}</TableCell></TableRow>
              ))}
              <TableRow className="font-semibold border-t-2"><TableCell>Total</TableCell><TableCell className="text-right">{fmt(summary.outwardTotal.taxable)}</TableCell><TableCell className="text-right">{fmt(summary.outwardTotal.cgst)}</TableCell><TableCell className="text-right">{fmt(summary.outwardTotal.sgst)}</TableCell><TableCell className="text-right">{fmt(summary.outwardTotal.igst)}</TableCell></TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Table 6 — ITC Availed (from vendor bills)</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3 text-sm">
            <div><div className="text-muted-foreground">CGST</div><div className="text-xl font-semibold">₹{fmt(summary.itc.cgst)}</div></div>
            <div><div className="text-muted-foreground">SGST</div><div className="text-xl font-semibold">₹{fmt(summary.itc.sgst)}</div></div>
            <div><div className="text-muted-foreground">IGST</div><div className="text-xl font-semibold">₹{fmt(summary.itc.igst)}</div></div>
          </div>
          <p className="text-xs text-muted-foreground mt-3">ITC split assumes intra-state vendor bills allocate evenly to CGST/SGST. For exact filings, reconcile against GSTR-2B.</p>
        </CardContent>
      </Card>
    </div>
  );
}

function buildGstr9(out: any[], inp: any[]) {
  const byRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
  let exempt = 0;
  for (const r of out) {
    const lines = r.gst_invoice_lines ?? [];
    if (r.gst_mode === "exempt" || (Number(r.basic_amount ?? 0) > 0 && (Number(r.cgst ?? 0) + Number(r.sgst ?? 0) + Number(r.igst ?? 0)) === 0)) {
      exempt += Number(r.basic_amount ?? 0);
      continue;
    }
    if (lines.length === 0) {
      const rate = Number(r.basic_amount) > 0 ? round2(((Number(r.cgst ?? 0) + Number(r.sgst ?? 0) + Number(r.igst ?? 0)) / Number(r.basic_amount)) * 100) : 0;
      const g = byRate.get(rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      g.taxable += Number(r.basic_amount ?? 0); g.cgst += Number(r.cgst ?? 0); g.sgst += Number(r.sgst ?? 0); g.igst += Number(r.igst ?? 0);
      byRate.set(rate, g);
    } else {
      for (const l of lines) {
        const rate = Number(l.gst_rate ?? 0);
        const g = byRate.get(rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
        g.taxable += Number(l.taxable ?? 0); g.cgst += Number(l.cgst ?? 0); g.sgst += Number(l.sgst ?? 0); g.igst += Number(l.igst ?? 0);
        byRate.set(rate, g);
      }
    }
  }
  const table4 = Array.from(byRate.entries()).sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ label: `${rate}%`, taxable: round2(v.taxable), cgst: round2(v.cgst), sgst: round2(v.sgst), igst: round2(v.igst) }));
  const outwardTotal = table4.reduce((s, r) => ({ taxable: s.taxable + r.taxable, cgst: s.cgst + r.cgst, sgst: s.sgst + r.sgst, igst: s.igst + r.igst }), { taxable: 0, cgst: 0, sgst: 0, igst: 0 });

  // ITC: split GST equally CGST/SGST as approximation (IGST share = 0 unless vendors flagged inter — kept simple here)
  const itcGst = inp.reduce((s, r) => s + Number(r.gst_amount ?? 0), 0);
  const itc = { cgst: round2(itcGst / 2), sgst: round2(itcGst / 2), igst: 0 };

  return { table4, outwardTotal: { taxable: round2(outwardTotal.taxable), cgst: round2(outwardTotal.cgst), sgst: round2(outwardTotal.sgst), igst: round2(outwardTotal.igst) }, exempt: round2(exempt), itc };
}

/* ============ shared ============ */

function PreviewTable({ headers, rows }: { headers: string[]; rows: any[][] }) {
  return (
    <Card><CardContent className="overflow-auto p-0">
      <Table>
        <TableHeader><TableRow>{headers.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 ? <TableRow><TableCell colSpan={headers.length} className="text-center text-muted-foreground py-8">No data</TableCell></TableRow> :
            rows.slice(0, 50).map((r, i) => (<TableRow key={i}>{r.map((c, j) => <TableCell key={j} className="text-xs">{String(c ?? "")}</TableCell>)}</TableRow>))
          }
          {rows.length > 50 && <TableRow><TableCell colSpan={headers.length} className="text-center text-xs text-muted-foreground">…showing first 50 of {rows.length}</TableCell></TableRow>}
        </TableBody>
      </Table>
    </CardContent></Card>
  );
}

function KPI({ title, value }: { title: string; value: string }) {
  return <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">{title}</div><div className="text-2xl font-semibold mt-1">{value}</div></CardContent></Card>;
}
