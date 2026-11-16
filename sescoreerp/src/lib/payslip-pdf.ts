import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface Slip {
  basic: number; hra: number; allowances: number; overtime: number; reimbursements: number;
  gross: number; pf: number; esi: number; pt: number; tds: number; other_deductions: number;
  total_deductions: number; net_pay: number; days_worked: number; days_absent: number;
}
interface Run { period_year: number; period_month: number; }
interface Employee {
  full_name: string; employee_code: string;
  designation: string | null; department: string | null;
  pan: string | null; bank_account: string | null; ifsc: string | null; pf_number: string | null;
}

const fmt = (n: number) => "Rs. " + Number(n ?? 0).toLocaleString("en-IN");
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "long" });

function numToWords(num: number): string {
  if (!num) return "Zero";
  const a = ["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten",
    "Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const b = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  const inWords = (n: number): string => {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n/10)] + (n%10 ? " " + a[n%10] : "");
    if (n < 1000) return a[Math.floor(n/100)] + " Hundred" + (n%100 ? " " + inWords(n%100) : "");
    if (n < 100000) return inWords(Math.floor(n/1000)) + " Thousand" + (n%1000 ? " " + inWords(n%1000) : "");
    if (n < 10000000) return inWords(Math.floor(n/100000)) + " Lakh" + (n%100000 ? " " + inWords(n%100000) : "");
    return inWords(Math.floor(n/10000000)) + " Crore" + (n%10000000 ? " " + inWords(n%10000000) : "");
  };
  return inWords(Math.round(num)) + " Rupees Only";
}

export function generatePayslipPdf({ slip, run, employee }: { slip: Slip; run: Run; employee: Employee }) {
  const doc = new jsPDF();
  const w = doc.internal.pageSize.getWidth();

  doc.setFontSize(16); doc.setFont("helvetica", "bold");
  doc.text("PAYSLIP", w/2, 18, { align: "center" });
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`For ${monthName(run.period_month)} ${run.period_year}`, w/2, 25, { align: "center" });

  // Employee block
  autoTable(doc, {
    startY: 32,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 1.5 },
    body: [
      ["Employee", employee.full_name, "Code", employee.employee_code],
      ["Designation", employee.designation ?? "—", "Department", employee.department ?? "—"],
      ["PAN", employee.pan ?? "—", "PF No.", employee.pf_number ?? "—"],
      ["Bank A/C", employee.bank_account ?? "—", "IFSC", employee.ifsc ?? "—"],
      ["Days worked", String(slip.days_worked ?? 0), "Days absent", String(slip.days_absent ?? 0)],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 30 }, 2: { fontStyle: "bold", cellWidth: 30 } },
  });

  const earnings: [string, string][] = [
    ["Basic", fmt(slip.basic)], ["HRA", fmt(slip.hra)],
    ["Allowances", fmt(slip.allowances)], ["Overtime", fmt(slip.overtime)],
    ["Reimbursements", fmt(slip.reimbursements)],
  ];
  const deductions: [string, string][] = [
    ["Provident Fund", fmt(slip.pf)], ["ESI", fmt(slip.esi)],
    ["Professional Tax", fmt(slip.pt)], ["TDS", fmt(slip.tds)],
    ["Other", fmt(slip.other_deductions)],
  ];
  const rows: any[] = [];
  for (let i = 0; i < Math.max(earnings.length, deductions.length); i++) {
    rows.push([earnings[i]?.[0] ?? "", earnings[i]?.[1] ?? "", deductions[i]?.[0] ?? "", deductions[i]?.[1] ?? ""]);
  }

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 4,
    head: [["Earnings", "Amount", "Deductions", "Amount"]],
    body: rows,
    foot: [["Gross", fmt(slip.gross), "Total deductions", fmt(slip.total_deductions)]],
    theme: "grid",
    styles: { fontSize: 9 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: 0, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right" }, 3: { halign: "right" } },
  });

  const yEnd = (doc as any).lastAutoTable.finalY + 8;
  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text(`Net Pay: ${fmt(slip.net_pay)}`, 14, yEnd);
  doc.setFontSize(9); doc.setFont("helvetica", "italic");
  doc.text(`(${numToWords(slip.net_pay)})`, 14, yEnd + 6);

  // Income tax (TDS) note
  if (slip.tds > 0) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    const annualGross = slip.gross * 12;
    doc.text(
      `TDS computed on projected annual gross ${fmt(annualGross)} as per applicable income-tax slabs.`,
      14, yEnd + 14,
    );
  }

  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text("This is a computer-generated payslip and does not require a signature.", w/2, 285, { align: "center" });

  doc.save(`Payslip-${employee.employee_code}-${run.period_year}-${String(run.period_month).padStart(2,"0")}.pdf`);
}
