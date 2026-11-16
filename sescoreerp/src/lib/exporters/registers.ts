import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { exportToExcel, exportToPdf, todayStamp, fmtDate } from "./aging-export";

const inr = (n: number | null | undefined) =>
  "Rs. " + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const num = (n: any) => Number(n ?? 0);

// =================== PO Register ===================

export function exportPORegister(rows: any[], kind: "pdf" | "excel") {
  const cols = ["PO #", "Date", "Vendor", "Project", "Status", "Value (Rs.)"];
  const data = rows.map((r) => [
    r.po_no ?? "",
    fmtDate(r.po_date),
    r.vendors?.name ?? "—",
    r.projects?.name ?? "—",
    r.status ?? "",
    Number(r.grand_total ?? 0),
  ]);
  const total = rows.reduce((s, r) => s + num(r.grand_total), 0);
  if (kind === "excel") {
    return exportToExcel(`po-register-${todayStamp()}.xlsx`, [
      { name: "PO Register", columns: cols, rows: data, totalsRow: ["", "", "", "", "TOTAL", total] },
    ]);
  }
  exportToPdf(`po-register-${todayStamp()}.pdf`, "Purchase Order Register",
    cols, data.map((r) => [r[0], r[1], r[2], r[3], r[4], inr(r[5] as number)]),
    { filter: `${rows.length} POs · Total ${inr(total)}` });
}

// =================== PO single (with HSN/GST) ===================

export async function exportPOSingle(poId: string, kind: "pdf" | "excel") {
  const [{ data: po }, { data: lines = [] }] = await Promise.all([
    supabase.from("purchase_orders").select("*,vendors(name,gstin,address)").eq("id", poId).maybeSingle(),
    supabase.from("purchase_order_lines").select("*,item_master(code,name,hsn_sac,gst_rate)").eq("po_id", poId),
  ]);
  if (!po) throw new Error("PO not found");
  const project = po.project_id
    ? (await supabase.from("projects").select("name,project_code").eq("id", po.project_id).maybeSingle()).data
    : null;

  const lineRows = (lines ?? []).map((l: any) => {
    const qty = num(l.qty);
    const rate = num(l.rate);
    const taxable = qty * rate;
    const gstRate = num(l.gst_rate ?? l.item_master?.gst_rate ?? 18);
    const tax = (taxable * gstRate) / 100;
    return {
      item: l.item_master?.name ?? l.description ?? "",
      hsn: l.item_master?.hsn_sac ?? "",
      qty, uom: l.uom ?? l.item_master?.uom ?? "",
      rate, taxable, gstRate, tax, total: taxable + tax,
    };
  });

  // HSN summary grouped by hsn|gstRate
  const groups = new Map<string, { hsn: string; rate: number; taxable: number; tax: number }>();
  for (const r of lineRows) {
    const key = `${r.hsn || "—"}|${r.gstRate}`;
    const g = groups.get(key) ?? { hsn: r.hsn || "—", rate: r.gstRate, taxable: 0, tax: 0 };
    g.taxable += r.taxable; g.tax += r.tax;
    groups.set(key, g);
  }
  const hsnRows = Array.from(groups.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));
  const totalTaxable = lineRows.reduce((s, r) => s + r.taxable, 0);
  const totalTax = lineRows.reduce((s, r) => s + r.tax, 0);
  const grand = totalTaxable + totalTax;

  if (kind === "excel") {
    return exportToExcel(`PO-${po.po_no}.xlsx`, [
      {
        name: "Header",
        columns: ["Field", "Value"],
        rows: [
          ["PO #", po.po_no], ["Date", fmtDate(po.po_date)],
          ["Vendor", po.vendors?.name ?? ""], ["Vendor GSTIN", po.vendors?.gstin ?? ""],
          ["Project", project?.name ?? ""], ["Status", po.status ?? ""],
          ["Delivery date", fmtDate(po.delivery_date)],
        ],
      },
      {
        name: "Lines",
        columns: ["Item", "HSN/SAC", "Qty", "UOM", "Rate", "Taxable", "GST %", "Tax", "Total"],
        rows: lineRows.map((r) => [r.item, r.hsn, r.qty, r.uom, r.rate, r.taxable, r.gstRate, r.tax, r.total]),
        totalsRow: ["TOTAL", "", "", "", "", totalTaxable, "", totalTax, grand],
      },
      {
        name: "HSN Summary",
        columns: ["HSN/SAC", "GST %", "Taxable Value", "Tax Amount", "Total"],
        rows: hsnRows.map((g) => [g.hsn, g.rate, g.taxable, g.tax, g.taxable + g.tax]),
        totalsRow: ["TOTAL", "", totalTaxable, totalTax, grand],
      },
    ]);
  }

  // PDF
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  doc.setFontSize(14); doc.setFont("helvetica", "bold");
  doc.text("PURCHASE ORDER", W / 2, 40, { align: "center" });
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`PO #: ${po.po_no}`, 40, 70);
  doc.text(`Date: ${fmtDate(po.po_date)}`, 40, 86);
  doc.text(`Vendor: ${po.vendors?.name ?? ""}`, 40, 102);
  if (po.vendors?.gstin) doc.text(`GSTIN: ${po.vendors.gstin}`, 40, 118);
  doc.text(`Project: ${project?.name ?? ""}`, W - 40, 70, { align: "right" });
  doc.text(`Status: ${po.status ?? ""}`, W - 40, 86, { align: "right" });
  doc.text(`Delivery: ${fmtDate(po.delivery_date)}`, W - 40, 102, { align: "right" });

  autoTable(doc, {
    startY: 140,
    head: [["#", "Item", "HSN", "Qty", "UOM", "Rate", "Taxable", "GST%", "Tax", "Total"]],
    body: lineRows.map((r, i) => [
      i + 1, r.item, r.hsn, r.qty, r.uom,
      inr(r.rate), inr(r.taxable), `${r.gstRate}%`, inr(r.tax), inr(r.total),
    ]),
    foot: [["", "TOTAL", "", "", "", "", inr(totalTaxable), "", inr(totalTax), inr(grand)]],
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [217, 70, 37], textColor: 255 },
    footStyles: { fillColor: [240, 240, 240], textColor: 0, fontStyle: "bold" },
  });

  const yAfter = (doc as any).lastAutoTable.finalY + 20;
  doc.setFontSize(10); doc.setFont("helvetica", "bold");
  doc.text("HSN / SAC Summary", 40, yAfter);
  autoTable(doc, {
    startY: yAfter + 8,
    head: [["HSN/SAC", "GST %", "Taxable Value", "Tax Amount", "Total"]],
    body: hsnRows.map((g) => [g.hsn, `${g.rate}%`, inr(g.taxable), inr(g.tax), inr(g.taxable + g.tax)]),
    foot: [["TOTAL", "", inr(totalTaxable), inr(totalTax), inr(grand)]],
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [217, 70, 37], textColor: 255 },
    footStyles: { fillColor: [240, 240, 240], textColor: 0, fontStyle: "bold" },
  });

  doc.save(`PO-${po.po_no}.pdf`);
}

// =================== GRN Register ===================

export function exportGRNRegister(rows: any[], kind: "pdf" | "excel") {
  const cols = ["GRN #", "Received", "PO", "Vendor", "Status"];
  const data = rows.map((r) => [
    r.grn_no ?? "", r.received_at ? format(new Date(r.received_at), "dd MMM yyyy HH:mm") : "",
    r.purchase_orders?.po_no ?? "—",
    r.purchase_orders?.vendors?.name ?? "—",
    r.status ?? "",
  ]);
  if (kind === "excel") {
    return exportToExcel(`grn-register-${todayStamp()}.xlsx`, [{ name: "GRN Register", columns: cols, rows: data }]);
  }
  exportToPdf(`grn-register-${todayStamp()}.pdf`, "GRN Register", cols, data, { filter: `${rows.length} GRNs` });
}

export async function exportGRNSingle(grnId: string, kind: "pdf" | "excel") {
  const [{ data: grn }, { data: lines = [] }] = await Promise.all([
    supabase.from("grns").select("*,purchase_orders(po_no,vendors(name,gstin)),warehouses(name)").eq("id", grnId).maybeSingle(),
    supabase.from("grn_lines").select("*,item_master(code,name,hsn_sac,gst_rate,uom)").eq("grn_id", grnId),
  ]);
  if (!grn) throw new Error("GRN not found");

  const lineRows = (lines ?? []).map((l: any) => {
    const qty = num(l.qty_accepted ?? l.qty_received);
    const rate = num(l.rate);
    const taxable = qty * rate;
    const gstRate = num(l.item_master?.gst_rate ?? 18);
    const tax = (taxable * gstRate) / 100;
    return {
      item: l.item_master?.name ?? "",
      hsn: l.item_master?.hsn_sac ?? "",
      received: num(l.qty_received), accepted: num(l.qty_accepted ?? l.qty_received),
      uom: l.item_master?.uom ?? "",
      rate, taxable, gstRate, tax, total: taxable + tax, remarks: l.remarks ?? "",
    };
  });
  const totalTaxable = lineRows.reduce((s, r) => s + r.taxable, 0);
  const totalTax = lineRows.reduce((s, r) => s + r.tax, 0);

  if (kind === "excel") {
    return exportToExcel(`GRN-${grn.grn_no}.xlsx`, [
      {
        name: "Header",
        columns: ["Field", "Value"],
        rows: [
          ["GRN #", grn.grn_no], ["Received", grn.received_at ? format(new Date(grn.received_at), "dd MMM yyyy HH:mm") : ""],
          ["PO #", grn.purchase_orders?.po_no ?? ""], ["Vendor", grn.purchase_orders?.vendors?.name ?? ""],
          ["Warehouse", grn.warehouses?.name ?? ""], ["Status", grn.status ?? ""],
        ],
      },
      {
        name: "Lines",
        columns: ["Item", "HSN/SAC", "Received", "Accepted", "UOM", "Rate", "Taxable", "GST %", "Tax", "Total", "Remarks"],
        rows: lineRows.map((r) => [r.item, r.hsn, r.received, r.accepted, r.uom, r.rate, r.taxable, r.gstRate, r.tax, r.total, r.remarks]),
        totalsRow: ["TOTAL", "", "", "", "", "", totalTaxable, "", totalTax, totalTaxable + totalTax, ""],
      },
    ]);
  }

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  doc.setFontSize(14); doc.setFont("helvetica", "bold");
  doc.text("GOODS RECEIPT NOTE", W / 2, 40, { align: "center" });
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`GRN #: ${grn.grn_no}`, 40, 70);
  doc.text(`PO: ${grn.purchase_orders?.po_no ?? "—"}`, 40, 86);
  doc.text(`Vendor: ${grn.purchase_orders?.vendors?.name ?? "—"}`, 40, 102);
  doc.text(`Warehouse: ${grn.warehouses?.name ?? "—"}`, W - 40, 70, { align: "right" });
  doc.text(`Status: ${grn.status ?? ""}`, W - 40, 86, { align: "right" });
  doc.text(`Received: ${grn.received_at ? format(new Date(grn.received_at), "dd MMM yyyy HH:mm") : "—"}`, W - 40, 102, { align: "right" });

  autoTable(doc, {
    startY: 130,
    head: [["#", "Item", "HSN", "Recv", "Acc", "UOM", "Rate", "Taxable", "GST%", "Tax", "Total"]],
    body: lineRows.map((r, i) => [
      i + 1, r.item, r.hsn, r.received, r.accepted, r.uom,
      inr(r.rate), inr(r.taxable), `${r.gstRate}%`, inr(r.tax), inr(r.total),
    ]),
    foot: [["", "TOTAL", "", "", "", "", "", inr(totalTaxable), "", inr(totalTax), inr(totalTaxable + totalTax)]],
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [217, 70, 37], textColor: 255 },
    footStyles: { fillColor: [240, 240, 240], textColor: 0, fontStyle: "bold" },
  });

  doc.save(`GRN-${grn.grn_no}.pdf`);
}

// =================== RA Bills Register ===================

export function exportRABillRegister(rows: any[], projectName: string, kind: "pdf" | "excel") {
  const cols = ["Bill #", "Date", "Period", "Gross", "Retention", "Mob. Recovery", "Net Payable", "Status"];
  const data = rows.map((r) => [
    r.bill_no ?? "",
    fmtDate(r.bill_date),
    `${fmtDate(r.period_from)} – ${fmtDate(r.period_to)}`,
    num(r.gross_value ?? r.amount),
    num(r.retention_amount),
    num(r.mobilization_recovery),
    num(r.net_payable),
    r.status ?? "",
  ]);
  const totals = rows.reduce((acc, r) => ({
    g: acc.g + num(r.gross_value ?? r.amount),
    re: acc.re + num(r.retention_amount),
    mb: acc.mb + num(r.mobilization_recovery),
    n: acc.n + num(r.net_payable),
  }), { g: 0, re: 0, mb: 0, n: 0 });
  const fname = `ra-bills-${projectName.replace(/\W+/g, "_")}-${todayStamp()}`;
  if (kind === "excel") {
    return exportToExcel(`${fname}.xlsx`, [{
      name: "RA Bills", columns: cols, rows: data,
      totalsRow: ["", "", "TOTAL", totals.g, totals.re, totals.mb, totals.n, ""],
    }]);
  }
  exportToPdf(`${fname}.pdf`, `RA Bills Register — ${projectName}`,
    cols,
    data.map((r) => [r[0], r[1], r[2], inr(r[3] as number), inr(r[4] as number), inr(r[5] as number), inr(r[6] as number), r[7]]),
    { filter: `${rows.length} bills · Net ${inr(totals.n)}` });
}

// =================== Payroll Register ===================

export async function exportPayrollRegister(runId: string, kind: "pdf" | "excel") {
  const [{ data: run }, { data: slips = [] }] = await Promise.all([
    supabase.from("payroll_runs").select("*").eq("id", runId).maybeSingle(),
    supabase.from("payslips").select("*").eq("payroll_run_id", runId),
  ]);
  if (!run) throw new Error("Run not found");
  const ids = [...new Set((slips ?? []).map((s: any) => s.employee_id))];
  const empMap = new Map<string, any>();
  if (ids.length) {
    const { data: emps } = await supabase.from("employees")
      .select("id,employee_code,full_name,department,designation,pan,bank_account,ifsc")
      .in("id", ids);
    (emps ?? []).forEach((e: any) => empMap.set(e.id, e));
  }
  const monthLabel = `${new Date(2000, run.period_month - 1).toLocaleString("en", { month: "short" })}-${run.period_year}`;
  const cols = ["Code", "Employee", "Dept", "PAN", "Days W", "Days A", "Basic", "HRA", "Allow", "OT", "Gross", "PF", "ESI", "PT", "TDS", "Other", "Deductions", "Net Pay", "Bank A/C", "IFSC"];
  const lines = (slips ?? []).map((s: any) => {
    const e = empMap.get(s.employee_id) ?? {};
    return [
      e.employee_code ?? "", e.full_name ?? "", e.department ?? "", e.pan ?? "",
      num(s.days_worked), num(s.days_absent),
      num(s.basic), num(s.hra), num(s.allowances), num(s.overtime), num(s.gross),
      num(s.pf), num(s.esi), num(s.pt), num(s.tds), num(s.other_deductions),
      num(s.total_deductions), num(s.net_pay),
      e.bank_account ?? "", e.ifsc ?? "",
    ];
  });
  const sum = (k: number) => lines.reduce((t: number, r: any[]) => t + num(r[k]), 0);
  const totalsRow = ["", "TOTAL", "", "", "", "",
    sum(6), sum(7), sum(8), sum(9), sum(10), sum(11), sum(12), sum(13), sum(14), sum(15), sum(16), sum(17), "", ""];

  const fname = `payroll-register-${monthLabel}`;
  if (kind === "excel") {
    return exportToExcel(`${fname}.xlsx`, [{ name: `Payroll ${monthLabel}`, columns: cols, rows: lines, totalsRow }]);
  }
  // landscape PDF
  exportToPdf(`${fname}.pdf`, `Payroll Register — ${monthLabel}`,
    cols,
    lines.map((r: any[]) => r.map((c, i) => (i >= 6 && i <= 17 ? inr(num(c)) : c))),
    { filter: `${lines.length} employees · Net ${inr(num(run.total_net))}` });
}

// =================== Attendance Register ===================

export async function exportAttendanceRegister(opts: { from: string; to: string }, kind: "pdf" | "excel") {
  const { from, to } = opts;
  const { data: emps = [] } = await supabase.from("employees")
    .select("id,employee_code,full_name,department")
    .eq("employment_status", "active").order("full_name");
  const empIds = (emps ?? []).map((e: any) => e.id);
  let attRows: any[] = [];
  if (empIds.length) {
    const { data } = await supabase.from("attendance")
      .select("employee_id,attendance_date,check_in,check_out,total_hours,status")
      .in("employee_id", empIds).gte("attendance_date", from).lte("attendance_date", to);
    attRows = data ?? [];
  }
  // build date list
  const dates: string[] = [];
  const d0 = new Date(from); const d1 = new Date(to);
  for (let d = new Date(d0); d <= d1; d.setDate(d.getDate() + 1)) dates.push(d.toISOString().slice(0, 10));

  const map = new Map<string, Map<string, any>>();
  for (const e of emps as any[]) map.set(e.id, new Map());
  for (const a of attRows) {
    const m = map.get(a.employee_id);
    if (m) m.set(a.attendance_date, a);
  }

  const codeFor = (a: any) => {
    if (!a) return "A";
    if (a.status === "leave") return "L";
    if (a.status === "holiday") return "H";
    if (a.status === "weekoff") return "W";
    if (a.check_in) return "P";
    return "A";
  };

  const cols = ["Code", "Employee", "Dept", ...dates.map((d) => d.slice(8)), "Present", "Absent", "Leave", "Hours"];
  const rows = (emps as any[]).map((e) => {
    const m = map.get(e.id) ?? new Map();
    let p = 0, a = 0, l = 0, h = 0;
    const cells = dates.map((d) => {
      const c = codeFor(m.get(d));
      if (c === "P") p++; else if (c === "A") a++; else if (c === "L") l++;
      h += num(m.get(d)?.total_hours);
      return c;
    });
    return [e.employee_code, e.full_name, e.department ?? "", ...cells, p, a, l, Number(h.toFixed(1))];
  });

  const monthLabel = `${from}_to_${to}`;
  const fname = `attendance-register-${monthLabel}`;
  if (kind === "excel") {
    return exportToExcel(`${fname}.xlsx`, [{ name: "Attendance", columns: cols, rows }]);
  }
  exportToPdf(`${fname}.pdf`, `Attendance Register (${from} → ${to})`,
    cols, rows,
    { filter: `${(emps as any[]).length} employees · Legend: P Present · A Absent · L Leave · H Holiday · W Week-off` });
}
