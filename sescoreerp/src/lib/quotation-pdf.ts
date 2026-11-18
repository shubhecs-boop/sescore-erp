import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { numToWords } from "./num-to-words";

// Edit here to update letterhead. Will be replaced by /admin/invoice-settings later.
export const BRANDING = {
  name: "SES Projects Pvt. Ltd.",
  address: "Plot 14, Industrial Area, Phase II, Pune – 411019, Maharashtra, India",
  gstin: "27AABCS1234A1Z5",
  state_code: "27",
  state_name: "Maharashtra",
  email: "accounts@sesprojects.in",
  phone: "+91 20 1234 5678",
  website: "www.sesprojects.in",
};

interface QLine {
  description: string;
  specification?: string | null;
  unit?: string | null;
  hsn_sac?: string | null;
  qty: number;
  rate: number;
  tax_rate: number;
}
interface QQuote {
  quote_no: string;
  quote_date: string;
  valid_until?: string | null;
  status: string;
  title?: string | null;
  notes?: string | null;
  terms?: string | null;
}
interface QClient {
  name?: string | null;
  contact_person?: string | null;
  address?: string | null;
  gstin?: string | null;
  state_code?: string | null;
  email?: string | null;
  phone?: string | null;
}

const fmt = (n: number) =>
  Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const DEFAULT_TERMS = [
  "Prices are quoted in INR and exclusive of GST unless stated otherwise.",
  "Validity: 30 days from the date of this quotation.",
  "Payment: 50% advance with PO, balance against pro-forma invoice before dispatch.",
  "Delivery: 4–6 weeks from receipt of confirmed PO and advance.",
  "Taxes & duties extra at actuals as applicable on the date of supply.",
  "Disputes subject to jurisdiction of courts at Pune, Maharashtra.",
];

export function generateQuotationPDF(quote: QQuote & { approval_status?: string }, lines: QLine[], client: QClient | null) {
  const doc = new jsPDF();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  const approval = (quote as any).approval_status ?? "draft";
  if (approval !== "approved") {
    const label = approval === "pending_review" ? "PENDING REVIEW" : approval === "rejected" ? "REJECTED" : "DRAFT";
    doc.setTextColor(220, 220, 220);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(80);
    doc.text(label, w / 2, h / 2, { align: "center", angle: 30 });
    doc.setTextColor(0);
  }

  const intra = !!client?.state_code && client.state_code === BRANDING.state_code;

  // Header band
  doc.setFillColor(20, 30, 50);
  doc.rect(0, 0, w, 28, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(14);
  doc.text(BRANDING.name, 14, 11);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text(BRANDING.address, 14, 16);
  doc.text(`GSTIN: ${BRANDING.gstin}  ·  State: ${BRANDING.state_name} (${BRANDING.state_code})`, 14, 20);
  doc.text(`${BRANDING.email}  ·  ${BRANDING.phone}  ·  ${BRANDING.website}`, 14, 24);

  doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text("QUOTATION", w - 14, 12, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text(`Quote #: ${quote.quote_no}`, w - 14, 18, { align: "right" });
  doc.text(`Date: ${quote.quote_date}`, w - 14, 22, { align: "right" });
  if (quote.valid_until) doc.text(`Valid Until: ${quote.valid_until}`, w - 14, 26, { align: "right" });

  doc.setTextColor(0);

  // Bill To
  let y = 36;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("Bill To", 14, y);
  doc.setFont("helvetica", "normal");
  y += 5;
  doc.text(client?.name ?? "—", 14, y); y += 4;
  if (client?.contact_person) { doc.text(`Attn: ${client.contact_person}`, 14, y); y += 4; }
  if (client?.address) {
    const lns = doc.splitTextToSize(client.address, 90);
    doc.text(lns, 14, y); y += 4 * lns.length;
  }
  if (client?.gstin) { doc.text(`GSTIN: ${client.gstin}`, 14, y); y += 4; }
  if (client?.state_code) { doc.text(`State Code: ${client.state_code}`, 14, y); y += 4; }

  doc.setFont("helvetica", "bold");
  doc.text("Status", w - 14, 36, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(quote.status.toUpperCase(), w - 14, 41, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.text("GST Treatment", w - 14, 47, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(intra ? "Intra-State (CGST + SGST)" : "Inter-State (IGST)", w - 14, 52, { align: "right" });

  if (quote.title) {
    y = Math.max(y, 60) + 2;
    doc.setFont("helvetica", "bold"); doc.text("Subject:", 14, y);
    doc.setFont("helvetica", "normal");
    const t = doc.splitTextToSize(quote.title, w - 40);
    doc.text(t, 30, y);
    y += 4 * t.length;
  }

  // Compute per-line tax
  const computed = lines.map((l, i) => {
    const taxable = Number(l.qty) * Number(l.rate);
    const gst = (taxable * Number(l.tax_rate)) / 100;
    const cgst = intra ? gst / 2 : 0;
    const sgst = intra ? gst / 2 : 0;
    const igst = intra ? 0 : gst;
    return {
      no: i + 1,
      description: l.specification?.trim() ? `${l.description}\n${l.specification.trim()}` : l.description,
      hsn: l.hsn_sac ?? "",
      qty: l.unit?.trim() ? `${Number(l.qty)} ${l.unit.trim()}` : Number(l.qty),
      rate: Number(l.rate),
      tax_rate: Number(l.tax_rate),
      taxable, cgst, sgst, igst,
      total: taxable + cgst + sgst + igst,
    };
  });

  const startY = Math.max(y + 4, 72);
  const head = intra
    ? [["#", "Description", "HSN/SAC", "Qty", "Rate", "Taxable", "GST%", "CGST", "SGST", "Total"]]
    : [["#", "Description", "HSN/SAC", "Qty", "Rate", "Taxable", "GST%", "IGST", "Total"]];
  const body = computed.map((c) => intra
    ? [c.no, c.description, c.hsn, c.qty, fmt(c.rate), fmt(c.taxable), `${c.tax_rate}%`, fmt(c.cgst), fmt(c.sgst), fmt(c.total)]
    : [c.no, c.description, c.hsn, c.qty, fmt(c.rate), fmt(c.taxable), `${c.tax_rate}%`, fmt(c.igst), fmt(c.total)]
  );

  autoTable(doc, {
    head, body, startY,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [20, 30, 50], textColor: 255 },
    columnStyles: { 1: { cellWidth: "auto" } },
  });

  let cy = (doc as any).lastAutoTable.finalY + 6;

  // HSN summary
  const groups = new Map<string, { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }>();
  for (const c of computed) {
    const key = `${c.hsn || "—"}|${c.tax_rate}`;
    const g = groups.get(key) ?? { hsn: c.hsn || "—", rate: c.tax_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
    g.taxable += c.taxable; g.cgst += c.cgst; g.sgst += c.sgst; g.igst += c.igst; g.total += c.total;
    groups.set(key, g);
  }
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("HSN / SAC Summary", 14, cy); cy += 2;
  autoTable(doc, {
    startY: cy,
    head: [["HSN/SAC", "GST%", "Taxable", "CGST", "SGST", "IGST", "Total"]],
    body: Array.from(groups.values()).map((g) => [g.hsn, `${g.rate}%`, fmt(g.taxable), fmt(g.cgst), fmt(g.sgst), fmt(g.igst), fmt(g.total)]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [60, 70, 90], textColor: 255 },
    tableWidth: w * 0.6,
    margin: { left: w - 14 - w * 0.6 },
  });
  cy = (doc as any).lastAutoTable.finalY + 6;

  // Totals
  const sub = computed.reduce((s, c) => s + c.taxable, 0);
  const cgst = computed.reduce((s, c) => s + c.cgst, 0);
  const sgst = computed.reduce((s, c) => s + c.sgst, 0);
  const igst = computed.reduce((s, c) => s + c.igst, 0);
  const total = sub + cgst + sgst + igst;

  const right = w - 14;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`Subtotal: Rs. ${fmt(sub)}`, right, cy, { align: "right" }); cy += 5;
  if (intra) {
    doc.text(`CGST: Rs. ${fmt(cgst)}`, right, cy, { align: "right" }); cy += 5;
    doc.text(`SGST: Rs. ${fmt(sgst)}`, right, cy, { align: "right" }); cy += 5;
  } else {
    doc.text(`IGST: Rs. ${fmt(igst)}`, right, cy, { align: "right" }); cy += 5;
  }
  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.text(`Grand Total: Rs. ${fmt(total)}`, right, cy, { align: "right" }); cy += 7;

  doc.setFont("helvetica", "italic"); doc.setFontSize(9);
  const words = doc.splitTextToSize(`Amount in words: ${numToWords(total)}`, w - 28);
  doc.text(words, 14, cy); cy += 4 * words.length + 4;

  // Notes
  if (quote.notes) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text("Notes", 14, cy); cy += 4;
    doc.setFont("helvetica", "normal");
    const n = doc.splitTextToSize(quote.notes, w - 28);
    doc.text(n, 14, cy); cy += 4 * n.length + 4;
  }

  // Terms
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("Terms & Conditions", 14, cy); cy += 4;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  const termsText = (quote.terms?.trim() ? quote.terms.split(/\r?\n/) : DEFAULT_TERMS)
    .map((t, i) => `${i + 1}. ${t.replace(/^\d+\.\s*/, "")}`);
  for (const t of termsText) {
    if (cy > h - 20) { doc.addPage(); cy = 20; }
    const lns = doc.splitTextToSize(t, w - 28);
    doc.text(lns, 14, cy); cy += 4 * lns.length + 1;
  }

  // Footer with page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7); doc.setTextColor(120);
    doc.text(
      `${BRANDING.name}  ·  Computer-generated quotation  ·  Page ${i} of ${pages}`,
      w / 2, h - 6, { align: "center" }
    );
    doc.setTextColor(0);
  }

  doc.save(`${quote.quote_no}.pdf`);
}
