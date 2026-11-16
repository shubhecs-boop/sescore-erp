import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { numToWords } from "./num-to-words";

interface InvoiceLine {
  line_no: number; description: string; hsn_sac: string | null;
  qty: number; rate: number; gst_rate: number;
  taxable: number; cgst: number; sgst: number; igst: number; total: number;
}
interface Invoice {
  invoice_no: string; invoice_date: string; due_date: string | null;
  basic_amount: number; cgst: number; sgst: number; igst: number; total: number;
  paid_amount: number; gst_mode: string; place_of_supply: string | null; notes: string | null;
  doc_type?: string | null;
  terms?: string | null;
  e_invoice_irn: string | null; irn_ack_no: string | null; irn_ack_date: string | null;
  clients?: { name: string; gstin: string | null; state_code: string | null; address?: string | null } | null;
}

const fmt = (n: number) => "Rs. " + Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

interface HsnRow { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number; }

function hsnSummary(lines: InvoiceLine[]): HsnRow[] {
  const map = new Map<string, HsnRow>();
  for (const l of lines) {
    const hsn = (l.hsn_sac || "—").trim() || "—";
    const rate = Number(l.gst_rate || 0);
    const key = `${hsn}|${rate}`;
    const cur = map.get(key) ?? { hsn, rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
    cur.taxable += Number(l.taxable || 0);
    cur.cgst += Number(l.cgst || 0);
    cur.sgst += Number(l.sgst || 0);
    cur.igst += Number(l.igst || 0);
    cur.total += Number(l.total || 0);
    map.set(key, cur);
  }
  return Array.from(map.values()).sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate);
}

export function generateInvoicePDF(inv: Invoice, lines: InvoiceLine[]) {
  const doc = new jsPDF();
  const w = doc.internal.pageSize.getWidth();
  const isProforma = (inv.doc_type ?? "tax") === "proforma";
  const heading = isProforma ? "PROFORMA INVOICE" : "TAX INVOICE";

  doc.setFontSize(16); doc.setFont("helvetica", "bold");
  doc.text(heading, w / 2, 16, { align: "center" });
  if (isProforma) {
    doc.setFontSize(8); doc.setFont("helvetica", "italic"); doc.setTextColor(140);
    doc.text("(Not a tax invoice — for quotation/advance only)", w / 2, 21, { align: "center" });
    doc.setTextColor(0);
  }

  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  doc.text(`${isProforma ? "Pro-forma" : "Invoice"} #: ${inv.invoice_no}`, 14, 28);
  doc.text(`Date: ${inv.invoice_date}`, 14, 33);
  if (inv.due_date) doc.text(`${isProforma ? "Valid Until" : "Due"}: ${inv.due_date}`, 14, 38);
  doc.text(`GST Mode: ${inv.gst_mode.toUpperCase()}`, w - 14, 28, { align: "right" });
  if (inv.place_of_supply) doc.text(`Place of supply: ${inv.place_of_supply}`, w - 14, 33, { align: "right" });

  doc.setFont("helvetica", "bold"); doc.text("Bill To:", 14, 48);
  doc.setFont("helvetica", "normal");
  doc.text(inv.clients?.name ?? "—", 14, 53);
  if (inv.clients?.gstin) doc.text(`GSTIN: ${inv.clients.gstin}`, 14, 58);
  if (inv.clients?.state_code) doc.text(`State: ${inv.clients.state_code}`, 14, 63);

  if (!isProforma && inv.e_invoice_irn) {
    doc.setFont("helvetica", "bold"); doc.text("E-Invoice", w - 14, 48, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`IRN: ${inv.e_invoice_irn}`, w - 14, 53, { align: "right" });
    if (inv.irn_ack_no) doc.text(`Ack: ${inv.irn_ack_no}`, w - 14, 57, { align: "right" });
    if (inv.irn_ack_date) doc.text(`Ack Date: ${new Date(inv.irn_ack_date).toLocaleString("en-IN")}`, w - 14, 61, { align: "right" });
    doc.setFontSize(9);
  }

  const isIntra = inv.gst_mode === "intra";
  const head = isIntra
    ? [["#", "Description", "HSN/SAC", "Qty", "Rate", "Taxable", "CGST", "SGST", "Total"]]
    : [["#", "Description", "HSN/SAC", "Qty", "Rate", "Taxable", "IGST", "Total"]];

  const body = lines.map((l) => isIntra
    ? [l.line_no, l.description, l.hsn_sac ?? "—", l.qty, fmt(l.rate), fmt(l.taxable), fmt(l.cgst), fmt(l.sgst), fmt(l.total)]
    : [l.line_no, l.description, l.hsn_sac ?? "—", l.qty, fmt(l.rate), fmt(l.taxable), fmt(l.igst), fmt(l.total)]
  );

  autoTable(doc, {
    head, body, startY: 70,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [40, 40, 40] },
    columnStyles: { 1: { cellWidth: "auto" } },
  });

  let y = (doc as any).lastAutoTable.finalY + 6;

  // HSN-wise tax summary
  const hsn = hsnSummary(lines);
  if (hsn.length > 0) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text("HSN/SAC-wise Summary", 14, y);
    const hsnHead = isIntra
      ? [["HSN/SAC", "GST%", "Taxable", "CGST", "SGST", "Total"]]
      : [["HSN/SAC", "GST%", "Taxable", "IGST", "Total"]];
    const hsnBody = hsn.map((h) => isIntra
      ? [h.hsn, `${h.rate}%`, fmt(h.taxable), fmt(h.cgst), fmt(h.sgst), fmt(h.total)]
      : [h.hsn, `${h.rate}%`, fmt(h.taxable), fmt(h.igst), fmt(h.total)]
    );
    const totalT = hsn.reduce((s, h) => s + h.taxable, 0);
    const totalC = hsn.reduce((s, h) => s + h.cgst, 0);
    const totalS = hsn.reduce((s, h) => s + h.sgst, 0);
    const totalI = hsn.reduce((s, h) => s + h.igst, 0);
    const totalG = hsn.reduce((s, h) => s + h.total, 0);
    const hsnFoot = isIntra
      ? [["Total", "", fmt(totalT), fmt(totalC), fmt(totalS), fmt(totalG)]]
      : [["Total", "", fmt(totalT), fmt(totalI), fmt(totalG)]];
    autoTable(doc, {
      head: hsnHead, body: hsnBody, foot: hsnFoot, startY: y + 2,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [60, 60, 60] },
      footStyles: { fillColor: [220, 220, 220], textColor: 20, fontStyle: "bold" },
      margin: { left: 14, right: 14 },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  const right = w - 14;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`Taxable: ${fmt(inv.basic_amount)}`, right, y, { align: "right" }); y += 5;
  if (isIntra) {
    doc.text(`CGST: ${fmt(inv.cgst)}`, right, y, { align: "right" }); y += 5;
    doc.text(`SGST: ${fmt(inv.sgst)}`, right, y, { align: "right" }); y += 5;
  } else {
    doc.text(`IGST: ${fmt(inv.igst)}`, right, y, { align: "right" }); y += 5;
  }
  doc.setFont("helvetica", "bold");
  doc.text(`Grand Total: ${fmt(inv.total)}`, right, y, { align: "right" }); y += 6;
  doc.setFont("helvetica", "normal");
  if (!isProforma && Number(inv.paid_amount) > 0) {
    doc.text(`Paid: ${fmt(inv.paid_amount)}`, right, y, { align: "right" }); y += 5;
    doc.text(`Balance Due: ${fmt(Number(inv.total) - Number(inv.paid_amount))}`, right, y, { align: "right" }); y += 6;
  }

  doc.setFont("helvetica", "italic");
  const words = doc.splitTextToSize(`Amount in words: ${numToWords(Number(inv.total))}`, w - 28);
  doc.text(words, 14, y + 2);
  y += 2 + words.length * 4;
  doc.setFont("helvetica", "normal");

  // Terms & Conditions
  if (inv.terms && inv.terms.trim()) {
    y += 6;
    doc.setFont("helvetica", "bold"); doc.text("Terms & Conditions:", 14, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    const termsLines = doc.splitTextToSize(inv.terms, w - 28);
    doc.text(termsLines, 14, y + 5);
    y += 5 + termsLines.length * 4;
    doc.setFontSize(9);
  }

  if (inv.notes) {
    y += 6;
    doc.setFont("helvetica", "bold"); doc.text("Notes:", 14, y);
    doc.setFont("helvetica", "normal");
    const split = doc.splitTextToSize(inv.notes, w - 28);
    doc.text(split, 14, y + 5);
  }

  const ph = doc.internal.pageSize.getHeight();
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text(
    isProforma
      ? "Pro-forma invoice — generated for reference only. Not valid for input tax credit."
      : "This is a computer-generated invoice.",
    w / 2, ph - 8, { align: "center" }
  );

  doc.save(`${inv.invoice_no}.pdf`);
}
