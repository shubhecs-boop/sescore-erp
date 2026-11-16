import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getForm16, listForm16Employees } from "@/lib/form16.functions";
import { unwrapServerResult } from "@/lib/server-fn-result";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";

export const Route = createFileRoute("/_authenticated/hrms/form16")({
  component: withRoleGate("/hrms/form16", Form16Page),
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Number(n || 0));

function defaultFY(): number {
  const now = new Date();
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
}

function Form16Page() {
  const [fyStart, setFyStart] = useState<number>(defaultFY());
  const [busyId, setBusyId] = useState<string | null>(null);
  const listFn = useServerFn(listForm16Employees);
  const getFn = useServerFn(getForm16);

  type ListResult = Awaited<ReturnType<typeof listForm16Employees>>;
  const { data, isLoading, refetch, isFetching, error } = useQuery({
    queryKey: ["form16-list", fyStart],
    queryFn: async () => unwrapServerResult<ListResult>(await listFn({ data: { fyStart } }), "employees"),
    retry: false,
  });
  const employees = data?.employees ?? [];

  async function downloadPDF(employeeId: string) {
    setBusyId(employeeId + "-pdf");
    try {
      const f = await unwrapServerResult<Awaited<ReturnType<typeof getForm16>>>(await getFn({ data: { employeeId, fyStart } }), "months");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const w = doc.internal.pageSize.getWidth();

      doc.setFontSize(14).setFont("helvetica", "bold").text("FORM NO. 16 — PART B", w / 2, 40, { align: "center" });
      doc.setFontSize(9).setFont("helvetica", "normal");
      doc.text(`Certificate under Section 203 of the Income-tax Act, 1961 for tax deducted at source on salary`, w / 2, 56, { align: "center" });
      doc.text(f.fy.label, w / 2, 70, { align: "center" });

      autoTable(doc, {
        startY: 88,
        theme: "grid",
        styles: { fontSize: 8 },
        head: [["Employer", "Employee"]],
        body: [
          [
            `${f.employer.name}\n${f.employer.address}\nTAN: ${f.employer.tan}\nPAN: ${f.employer.pan}`,
            `${f.employee.name} (${f.employee.code})\n${f.employee.designation || "-"} / ${f.employee.department || "-"}\nPAN: ${f.employee.pan || "-"}\nDOJ: ${f.employee.doj || "-"}`,
          ],
        ],
      });

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 12,
        theme: "striped",
        styles: { fontSize: 7 },
        head: [["Period", "Days", "Basic", "HRA", "Allow.", "OT", "Reimb.", "Gross", "PF", "ESI", "PT", "TDS", "Other", "Net"]],
        body: f.months.map((m) => [
          m.period, m.days_worked, inr(m.basic), inr(m.hra), inr(m.allowances),
          inr(m.overtime), inr(m.reimbursements), inr(m.gross), inr(m.pf), inr(m.esi),
          inr(m.pt), inr(m.tds), inr(m.other_deductions), inr(m.net_pay),
        ]),
        foot: [[
          "TOTAL", "", inr(f.totals.basic), inr(f.totals.hra), inr(f.totals.allowances),
          inr(f.totals.overtime), inr(f.totals.reimbursements), inr(f.totals.gross),
          inr(f.totals.pf), inr(f.totals.esi), inr(f.totals.pt), inr(f.totals.tds),
          inr(f.totals.other_deductions), inr(f.totals.net_pay),
        ]],
      });

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 12,
        theme: "grid",
        styles: { fontSize: 9 },
        head: [[`Income & Tax Computation (${f.tax.regime === "new" ? "New regime" : "Old regime"})`, "Amount (INR)"]],
        body: [
          ["1. Gross Salary", inr(f.tax.gross_salary)],
          ["2. Less: Standard Deduction u/s 16(ia)", inr(f.tax.standard_deduction)],
          ["3. Less: Professional Tax u/s 16(iii)", inr(f.tax.professional_tax)],
          ...(f.tax.regime === "old" ? [
            ["4. Less: 80C (capped ₹1,50,000)", inr(f.tax.section_80c)],
            ["5. Less: 80D (capped ₹25,000)", inr(f.tax.section_80d)],
            ["6. Less: HRA exemption", inr(f.tax.hra_exemption)],
            ["7. Less: Home loan interest (capped ₹2,00,000)", inr(f.tax.home_loan_interest)],
            ["8. Less: Other Chapter VI-A deductions", inr(f.tax.other_deductions)],
          ] : []),
          ["Taxable Income", inr(f.tax.taxable_income)],
          ["Tax on slabs", inr(f.tax.slab_tax)],
          ["Less: Rebate u/s 87A", inr(f.tax.rebate_87a)],
          ["Surcharge", inr(f.tax.surcharge)],
          ["Health & Education Cess (4%)", inr(f.tax.cess)],
          ["Total Tax Liability", inr(f.tax.total_tax_liability)],
          ["Total Tax Deducted at Source", inr(f.tax.tax_deducted)],
          ["Balance Tax Payable", inr(f.tax.balance_payable)],
        ],
      });

      doc.setFontSize(8);
      doc.text(
        "I, the undersigned, do hereby certify that the information given above is true, complete and correct, and is based on the books of account, documents, TDS statements, and other available records.",
        40,
        (doc as any).lastAutoTable.finalY + 24,
        { maxWidth: w - 80 }
      );
      doc.text(`Place: ${f.employer.address.split(",")[0] || "—"}`, 40, (doc as any).lastAutoTable.finalY + 70);
      doc.text(`Date: ${new Date().toLocaleDateString("en-IN")}`, 40, (doc as any).lastAutoTable.finalY + 85);
      doc.text("Authorized Signatory", w - 160, (doc as any).lastAutoTable.finalY + 85);

      doc.save(`Form16_${f.employee.code}_${fyStart}-${fyStart + 1}.pdf`);
    } catch (e: any) {
      toast.error(e.message || "Failed to generate PDF");
    } finally {
      setBusyId(null);
    }
  }

  async function downloadXLSX(employeeId: string) {
    setBusyId(employeeId + "-xlsx");
    try {
      const f = await unwrapServerResult<Awaited<ReturnType<typeof getForm16>>>(await getFn({ data: { employeeId, fyStart } }), "months");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Form 16");

      ws.mergeCells("A1:N1");
      ws.getCell("A1").value = `FORM 16 — PART B — ${f.fy.label}`;
      ws.getCell("A1").font = { bold: true, size: 14 };
      ws.getCell("A1").alignment = { horizontal: "center" };

      ws.addRow([]);
      ws.addRow(["Employer", f.employer.name, "", "TAN", f.employer.tan, "PAN", f.employer.pan]);
      ws.addRow(["Employee", f.employee.name, "Code", f.employee.code, "PAN", f.employee.pan || "-", "DOJ", f.employee.doj || "-"]);
      ws.addRow(["Designation", f.employee.designation || "-", "Department", f.employee.department || "-"]);
      ws.addRow([]);

      const headerRow = ws.addRow(["Period","Days","Basic","HRA","Allowances","OT","Reimb.","Gross","PF","ESI","PT","TDS","Other Ded.","Net Pay"]);
      headerRow.font = { bold: true };
      headerRow.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } }));

      f.months.forEach((m) => {
        ws.addRow([m.period, m.days_worked, m.basic, m.hra, m.allowances, m.overtime, m.reimbursements, m.gross, m.pf, m.esi, m.pt, m.tds, m.other_deductions, m.net_pay]);
      });
      const totalRow = ws.addRow(["TOTAL","", f.totals.basic, f.totals.hra, f.totals.allowances, f.totals.overtime, f.totals.reimbursements, f.totals.gross, f.totals.pf, f.totals.esi, f.totals.pt, f.totals.tds, f.totals.other_deductions, f.totals.net_pay]);
      totalRow.font = { bold: true };

      ws.addRow([]);
      ws.addRow([`Income & Tax Computation (${f.tax.regime === "new" ? "New regime" : "Old regime"})`, "Amount (INR)"]).font = { bold: true };
      ws.addRow(["Gross Salary", f.tax.gross_salary]);
      ws.addRow(["Less: Standard Deduction u/s 16(ia)", f.tax.standard_deduction]);
      ws.addRow(["Less: Professional Tax u/s 16(iii)", f.tax.professional_tax]);
      if (f.tax.regime === "old") {
        ws.addRow(["Less: 80C (capped 1.5L)", f.tax.section_80c]);
        ws.addRow(["Less: 80D (capped 25K)", f.tax.section_80d]);
        ws.addRow(["Less: HRA exemption", f.tax.hra_exemption]);
        ws.addRow(["Less: Home loan interest (capped 2L)", f.tax.home_loan_interest]);
        ws.addRow(["Less: Other Chapter VI-A", f.tax.other_deductions]);
      }
      ws.addRow(["Taxable Income", f.tax.taxable_income]).font = { bold: true };
      ws.addRow(["Tax on slabs", f.tax.slab_tax]);
      ws.addRow(["Less: Rebate 87A", f.tax.rebate_87a]);
      ws.addRow(["Surcharge", f.tax.surcharge]);
      ws.addRow(["Health & Education Cess (4%)", f.tax.cess]);
      ws.addRow(["Total Tax Liability", f.tax.total_tax_liability]).font = { bold: true };
      ws.addRow(["Total TDS", f.tax.tax_deducted]).font = { bold: true };
      ws.addRow(["Balance Payable", f.tax.balance_payable]).font = { bold: true };

      for (let i = 1; i <= 14; i++) ws.getColumn(i).width = i === 1 ? 22 : 12;
      for (let r = 7; r <= 7 + f.months.length + 8; r++) {
        for (let c = 3; c <= 14; c++) {
          const cell = ws.getRow(r).getCell(c);
          if (typeof cell.value === "number") cell.numFmt = "#,##0.00";
        }
      }

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Form16_${f.employee.code}_${fyStart}-${fyStart + 1}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e.message || "Failed to generate Excel");
    } finally {
      setBusyId(null);
    }
  }

  async function downloadAllPDF() {
    if (!employees.length) return;
    for (const e of employees) {
      await downloadPDF(e.id);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Form 16 Generator</h1>
        <p className="text-muted-foreground">Generate Part B TDS certificates from approved payroll runs.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Financial Year</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <Label>FY Start Year (April)</Label>
            <Input
              type="number"
              value={fyStart}
              onChange={(e) => setFyStart(Number(e.target.value))}
              className="w-32"
            />
          </div>
          <div className="text-sm text-muted-foreground">
            Period: <strong>01 Apr {fyStart}</strong> to <strong>31 Mar {fyStart + 1}</strong>
            {data && <> · Approved runs in FY: <strong>{data.runs ?? 0}</strong></>}
          </div>
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Refresh"}
          </Button>
          <Button onClick={downloadAllPDF} disabled={!employees.length}>
            <Download className="h-4 w-4 mr-2" /> Download All PDFs
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Eligible Employees ({employees.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              Couldn't load Form 16 data: {(error as Error).message}
            </div>
          ) : !employees.length ? (
            <p className="text-sm text-muted-foreground">
              No approved payroll data found for this FY. Approve at least one payroll run between Apr {fyStart} and Mar {fyStart + 1}.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>PAN</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead className="text-right">Months</TableHead>
                  <TableHead className="text-right">Gross (₹)</TableHead>
                  <TableHead className="text-right">TDS (₹)</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono text-xs">{e.code}</TableCell>
                    <TableCell className="font-medium">{e.name}</TableCell>
                    <TableCell className="font-mono text-xs">{e.pan || "—"}</TableCell>
                    <TableCell>{e.designation || "—"}</TableCell>
                    <TableCell className="text-right">{e.months}</TableCell>
                    <TableCell className="text-right">{inr(e.gross)}</TableCell>
                    <TableCell className="text-right">{inr(e.tds)}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadPDF(e.id)}
                        disabled={busyId === e.id + "-pdf"}
                      >
                        {busyId === e.id + "-pdf" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileText className="h-3 w-3 mr-1" />}
                        PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => downloadXLSX(e.id)}
                        disabled={busyId === e.id + "-xlsx"}
                      >
                        {busyId === e.id + "-xlsx" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileSpreadsheet className="h-3 w-3 mr-1" />}
                        Excel
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
