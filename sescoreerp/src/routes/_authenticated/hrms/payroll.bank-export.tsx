import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { listApprovedRuns, getBankExportRows, recordBankExport, type BankRow } from "@/lib/bank-export.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Download, FileSpreadsheet, AlertTriangle, Loader2, Banknote, Lock, ShieldCheck } from "lucide-react";
import ExcelJS from "exceljs";

export const Route = createFileRoute("/_authenticated/hrms/payroll/bank-export")({
  component: withRoleGate("/hrms/payroll/bank-export", BankExportPage),
});

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const inr = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

type Format = "hdfc" | "icici" | "sbi" | "generic" | "upi";

function csvEscape(v: any): string {
  const s = String(v ?? "");
  if (/[,"\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadBlob(name: string, content: string | Blob, mime = "text/csv") {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function buildCSV(format: Format, rows: BankRow[], period: string): string {
  const narration = `SAL-${period}`;
  switch (format) {
    case "hdfc": {
      // HDFC NetBanking corporate flat file
      const header = ["Beneficiary Name","Beneficiary Account No","IFSC","Amount","Payment Mode","Beneficiary Email","Narration","Customer Reference","Payment Date"];
      const today = new Date().toLocaleDateString("en-GB").replace(/\//g, "-");
      const data = rows.map((r) => [
        r.full_name, r.bank_account ?? "", r.ifsc ?? "", r.net_pay.toFixed(2), "NEFT",
        r.email ?? "", narration, r.employee_code, today,
      ]);
      return [header, ...data].map((r) => r.map(csvEscape).join(",")).join("\n");
    }
    case "icici": {
      // ICICI CIB Bulk - typical column order
      const header = ["PYMT_PROD_TYPE_CODE","PYMT_MODE","DEBIT_ACC_NO","BNF_NAME","BENE_ACC_NO","BENE_IFSC_CODE","AMOUNT","DEBIT_NARR","CREDIT_NARR","MOBILE_NUM","EMAIL_ID","BENE_ADDR1","PAYMENT_DATE","REF_NO"];
      const today = new Date().toISOString().slice(0, 10);
      const data = rows.map((r) => [
        "PAP","NEFT","",r.full_name, r.bank_account ?? "", r.ifsc ?? "", r.net_pay.toFixed(2),
        narration, narration, "", r.email ?? "", "", today, r.employee_code,
      ]);
      return [header, ...data].map((r) => r.map(csvEscape).join(",")).join("\n");
    }
    case "sbi": {
      // SBI Corporate (Vyapaar) bulk upload — simplified
      const header = ["Sl No","Beneficiary Name","Account Number","IFSC","Amount","Mode","Remarks"];
      const data = rows.map((r, i) => [i + 1, r.full_name, r.bank_account ?? "", r.ifsc ?? "", r.net_pay.toFixed(2), "NEFT", narration]);
      return [header, ...data].map((r) => r.map(csvEscape).join(",")).join("\n");
    }
    case "upi": {
      const header = ["Employee Code","Name","UPI VPA","Amount","Note"];
      const data = rows.map((r) => [r.employee_code, r.full_name, r.upi_vpa ?? "", r.net_pay.toFixed(2), narration]);
      return [header, ...data].map((r) => r.map(csvEscape).join(",")).join("\n");
    }
    case "generic":
    default: {
      const header = ["Employee Code","Name","Bank","Account","IFSC","Amount","Email","PAN","Narration"];
      const data = rows.map((r) => [r.employee_code, r.full_name, r.bank_name ?? "", r.bank_account ?? "", r.ifsc ?? "", r.net_pay.toFixed(2), r.email ?? "", r.pan ?? "", narration]);
      return [header, ...data].map((r) => r.map(csvEscape).join(",")).join("\n");
    }
  }
}

async function buildXLSX(rows: BankRow[], period: string, runLabel: string): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("NEFT Payment Advice");

  ws.mergeCells("A1:I1");
  ws.getCell("A1").value = `SALARY DISBURSEMENT — ${runLabel}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A1").alignment = { horizontal: "center" };

  ws.addRow([]);
  const head = ws.addRow(["Sl","Emp Code","Name","Bank","Account No","IFSC","Amount (INR)","Email","Narration"]);
  head.font = { bold: true };
  head.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } }));

  rows.forEach((r, i) => {
    const row = ws.addRow([i + 1, r.employee_code, r.full_name, r.bank_name ?? "", r.bank_account ?? "", r.ifsc ?? "", r.net_pay, r.email ?? "", `SAL-${period}`]);
    row.getCell(7).numFmt = "#,##0.00";
  });

  const totalRow = ws.addRow(["", "", "TOTAL", "", "", "", rows.reduce((a, r) => a + r.net_pay, 0)]);
  totalRow.font = { bold: true };
  totalRow.getCell(7).numFmt = "#,##0.00";

  [4,8,30,18,18,12,15,28,18].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function BankExportPage() {
  const listFn = useServerFn(listApprovedRuns);
  const getFn = useServerFn(getBankExportRows);
  const auditFn = useServerFn(recordBankExport);
  const [runId, setRunId] = useState<string>("");
  const [format, setFormat] = useState<Format>("hdfc");
  const [exporting, setExporting] = useState(false);

  const { data: runs = [], isLoading } = useQuery({
    queryKey: ["approved-runs"],
    queryFn: () => listFn({}),
  });

  const { data: bundle, isFetching } = useQuery({
    queryKey: ["bank-rows", runId],
    queryFn: () => getFn({ data: { runId } }),
    enabled: !!runId,
  });

  const period = useMemo(() => {
    if (!bundle?.run) return "";
    const r = bundle.run as any;
    return `${MONTHS[r.period_month - 1]}${r.period_year}`;
  }, [bundle]);

  const runLabel = useMemo(() => {
    if (!bundle?.run) return "";
    const r = bundle.run as any;
    return `${MONTHS[r.period_month - 1]} ${r.period_year}`;
  }, [bundle]);

  const isApproved = bundle?.run?.status === "approved";

  async function handleExport(kind: "csv" | "xlsx") {
    if (!bundle) return;
    if (!isApproved) {
      toast.error("This run is not approved. Bank file export is locked.");
      return;
    }
    if (!bundle.rows.length) {
      toast.error("No payable employees in this run");
      return;
    }
    setExporting(true);
    try {
      if (kind === "xlsx") {
        const blob = await buildXLSX(bundle.rows, period, runLabel);
        downloadBlob(`Payment_Advice_${period}.xlsx`, blob);
      } else {
        const csv = buildCSV(format, bundle.rows, period);
        downloadBlob(`Bank_${format.toUpperCase()}_${period}.csv`, csv);
      }
      toast.success(`Exported ${bundle.rows.length} payment instructions`);
      // Audit trail: record who downloaded which bank file (fire-and-forget).
      try {
        await auditFn({ data: {
          runId: (bundle.run as any).id,
          format: kind === "xlsx" ? "xlsx" : `csv-${format}`,
          row_count: bundle.rows.length,
          total_amount: bundle.totals.amount,
        }});
      } catch { /* non-blocking */ }
    } catch (e: any) {
      toast.error(e.message || "Export failed");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Banknote className="h-7 w-7" /> Bank File Export
        </h1>
        <p className="text-muted-foreground flex items-center gap-2">
          <Lock className="h-3.5 w-3.5" />
          Locked to <span className="font-medium">approved</span> payroll runs only — drafts and pending runs cannot be exported.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Select Approved Payroll Run</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Payroll Run</label>
            <Select value={runId} onValueChange={setRunId} disabled={isLoading}>
              <SelectTrigger><SelectValue placeholder={isLoading ? "Loading…" : "Choose run"} /></SelectTrigger>
              <SelectContent>
                {runs.map((r: any) => (
                  <SelectItem key={r.id} value={r.id}>
                    {MONTHS[r.period_month - 1]} {r.period_year} — ₹{inr(Number(r.total_net || 0))}
                  </SelectItem>
                ))}
                {!runs.length && !isLoading && <div className="px-2 py-1 text-sm text-muted-foreground">No approved runs</div>}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Bank Format</label>
            <Select value={format} onValueChange={(v) => setFormat(v as Format)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="hdfc">HDFC NetBanking (NEFT)</SelectItem>
                <SelectItem value="icici">ICICI CIB Bulk (NEFT)</SelectItem>
                <SelectItem value="sbi">SBI Corporate (NEFT)</SelectItem>
                <SelectItem value="generic">Generic NEFT CSV</SelectItem>
                <SelectItem value="upi">UPI Bulk Pay</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={() => handleExport("csv")} disabled={!bundle || !isApproved || exporting} title={!isApproved ? "Run must be approved" : undefined}>
              {exporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : !isApproved && bundle ? <Lock className="h-4 w-4 mr-2" /> : <Download className="h-4 w-4 mr-2" />}
              Download CSV
            </Button>
            <Button variant="outline" onClick={() => handleExport("xlsx")} disabled={!bundle || !isApproved || exporting} title={!isApproved ? "Run must be approved" : undefined}>
              {!isApproved && bundle ? <Lock className="h-4 w-4 mr-2" /> : <FileSpreadsheet className="h-4 w-4 mr-2" />}
              Excel Advice
            </Button>
          </div>
        </CardContent>
      </Card>

      {bundle?.run && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-primary" /> Approval Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Status:</span>
                {isApproved ? (
                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">APPROVED</Badge>
                ) : (
                  <Badge variant="destructive" className="uppercase">{bundle.run.status} — Export Locked</Badge>
                )}
              </div>
              {bundle.run.approved_at && (
                <div>
                  <span className="text-muted-foreground">Approved on:</span>{" "}
                  <span className="font-medium">{new Date(bundle.run.approved_at).toLocaleString()}</span>
                </div>
              )}
              {bundle.approver && (
                <div>
                  <span className="text-muted-foreground">Approved by:</span>{" "}
                  <span className="font-medium">{bundle.approver.full_name || bundle.approver.email || "—"}</span>
                </div>
              )}
              {bundle.run.approval_comment && (
                <div className="w-full text-muted-foreground italic">"{bundle.run.approval_comment}"</div>
              )}
            </div>
            {!isApproved && (
              <div className="mt-3 p-3 rounded-md border border-destructive/50 bg-destructive/10 text-sm flex items-start gap-2">
                <Lock className="h-4 w-4 mt-0.5 text-destructive" />
                <span>Bank file generation is disabled until this payroll run is approved by the maker-checker workflow.</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {runId && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Payment Preview {runLabel && `— ${runLabel}`}</CardTitle>
            {bundle && (
              <div className="text-right">
                <div className="text-2xl font-bold">₹{inr(bundle.totals.amount)}</div>
                <div className="text-xs text-muted-foreground">{bundle.totals.count} payments</div>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {isFetching ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : !bundle ? null : (
              <>
                {bundle.issues.length > 0 && (
                  <div className="mb-4 p-3 rounded-md border border-destructive/50 bg-destructive/10 text-sm">
                    <div className="flex items-center gap-2 font-medium text-destructive mb-2">
                      <AlertTriangle className="h-4 w-4" /> {bundle.issues.length} employee(s) have incomplete bank details
                    </div>
                    <ul className="list-disc pl-6 space-y-0.5">
                      {bundle.issues.map((i: any, idx: number) => (
                        <li key={idx}>{i.code} — {i.name} (missing: {i.missing.join(", ")})</li>
                      ))}
                    </ul>
                  </div>
                )}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead>IFSC</TableHead>
                      <TableHead className="text-right">Amount (₹)</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bundle.rows.map((r) => {
                      const ok = !!r.bank_account && !!r.ifsc;
                      return (
                        <TableRow key={r.employee_id}>
                          <TableCell className="font-mono text-xs">{r.employee_code}</TableCell>
                          <TableCell className="font-medium">{r.full_name}</TableCell>
                          <TableCell>{r.bank_name || "—"}</TableCell>
                          <TableCell className="font-mono text-xs">{r.bank_account || "—"}</TableCell>
                          <TableCell className="font-mono text-xs">{r.ifsc || "—"}</TableCell>
                          <TableCell className="text-right font-medium">{inr(r.net_pay)}</TableCell>
                          <TableCell>
                            {ok ? <Badge variant="secondary">Ready</Badge> : <Badge variant="destructive">Incomplete</Badge>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {!bundle.rows.length && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No payable payslips</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
