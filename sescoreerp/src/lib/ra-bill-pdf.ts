import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { fmtINR2 } from "@/lib/format";

type Bill = {
  id: string;
  bill_no: string;
  bill_date?: string | null;
  period_from?: string | null;
  period_to?: string | null;
  retention_pct?: number | null;
  mobilization_recovery?: number | null;
  gross_value?: number | null;
  amount?: number | null;
  retention_amount?: number | null;
  net_payable?: number | null;
  status?: string | null;
  invoice_id?: string | null;
  notes?: string | null;
};

export async function downloadRABillPdf(bill: Bill, projectId: string) {
  // Fetch lines, project, client, and linked invoice (if any) in parallel
  const [linesRes, projectRes, invoiceRes] = await Promise.all([
    supabase.from("ra_bill_lines").select("*").eq("ra_bill_id", bill.id).order("sort_order"),
    supabase.from("projects").select("name, project_code, client_id").eq("id", projectId).maybeSingle(),
    bill.invoice_id
      ? supabase.from("gst_invoices").select("invoice_no, invoice_date, total").eq("id", bill.invoice_id).maybeSingle()
      : Promise.resolve({ data: null } as any),
  ]);

  const lines = linesRes.data ?? [];
  const project = projectRes.data;
  const invoice = invoiceRes.data;

  let client: any = null;
  if (project?.client_id) {
    const { data } = await supabase.from("clients").select("name, gstin, state_code, address").eq("id", project.client_id).maybeSingle();
    client = data;
  }

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("RUNNING ACCOUNT BILL", pageW / 2, margin, { align: "center" });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Bill No: ${bill.bill_no}`, margin, margin + 24);
  doc.text(`Date: ${bill.bill_date ?? "—"}`, pageW - margin, margin + 24, { align: "right" });

  let y = margin + 44;
  doc.setFont("helvetica", "bold");
  doc.text("Project:", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(`${project?.name ?? ""}${project?.project_code ? ` (${project.project_code})` : ""}`, margin + 60, y);

  y += 14;
  doc.setFont("helvetica", "bold");
  doc.text("Client:", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(`${client?.name ?? "—"}${client?.gstin ? ` · GSTIN ${client.gstin}` : ""}`, margin + 60, y);

  y += 14;
  doc.setFont("helvetica", "bold");
  doc.text("Period:", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(`${bill.period_from ?? "—"}  to  ${bill.period_to ?? "—"}`, margin + 60, y);

  y += 14;
  doc.setFont("helvetica", "bold");
  doc.text("Status:", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(`${(bill.status ?? "").toUpperCase()}`, margin + 60, y);

  if (invoice) {
    y += 14;
    doc.setFont("helvetica", "bold");
    doc.text("Linked Invoice:", margin, y);
    doc.setFont("helvetica", "normal");
    doc.text(`${invoice.invoice_no}  ·  ${invoice.invoice_date}  ·  ${fmtINR2(Number(invoice.total))}`, margin + 100, y);
  }

  // Lines table
  autoTable(doc, {
    startY: y + 16,
    head: [["#", "Description", "UOM", "Cum Qty", "Prev Qty", "This Bill", "Rate", "Amount"]],
    body: lines.map((l: any, i: number) => [
      String(i + 1),
      l.description ?? "",
      l.uom ?? "",
      String(Number(l.cumulative_qty ?? 0)),
      String(Number(l.previous_qty ?? 0)),
      String(Number(l.this_qty ?? 0)),
      fmtINR2(Number(l.rate ?? 0)),
      fmtINR2(Number(l.amount ?? 0)),
    ]),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [40, 40, 40], textColor: 255 },
    columnStyles: {
      0: { halign: "right", cellWidth: 22 },
      3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" },
      6: { halign: "right" }, 7: { halign: "right" },
    },
    margin: { left: margin, right: margin },
  });

  const finalY = (doc as any).lastAutoTable.finalY ?? y + 40;

  const gross = Number(bill.gross_value ?? bill.amount ?? 0);
  const retPct = Number(bill.retention_pct ?? 0);
  const retention = Number(bill.retention_amount ?? (gross * retPct) / 100);
  const mob = Number(bill.mobilization_recovery ?? 0);
  const net = Number(bill.net_payable ?? gross - retention - mob);

  // Totals box (right-aligned)
  const boxX = pageW - margin - 240;
  const labelX = boxX + 8;
  const valueX = pageW - margin - 8;
  let ty = finalY + 16;

  const row = (label: string, value: string, opts?: { bold?: boolean; sub?: boolean }) => {
    doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    doc.setFontSize(opts?.bold ? 11 : 10);
    doc.text(label, labelX, ty);
    doc.text(value, valueX, ty, { align: "right" });
    ty += opts?.bold ? 18 : 14;
  };

  doc.setDrawColor(200);
  doc.rect(boxX, finalY + 6, 240, 88);

  row("Gross Value", fmtINR2(gross));
  row(`Less Retention (${retPct}%)`, `- ${fmtINR2(retention)}`);
  row("Less Mobilization Recovery", `- ${fmtINR2(mob)}`);
  ty += 2;
  doc.setDrawColor(120);
  doc.line(boxX + 4, ty - 8, boxX + 240 - 4, ty - 8);
  row("Net Payable", fmtINR2(net), { bold: true });

  // Footer signature lines
  const footerY = doc.internal.pageSize.getHeight() - 80;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.line(margin, footerY, margin + 140, footerY);
  doc.text("Prepared By", margin, footerY + 12);
  doc.line(pageW / 2 - 70, footerY, pageW / 2 + 70, footerY);
  doc.text("Checked By", pageW / 2 - 70, footerY + 12);
  doc.line(pageW - margin - 140, footerY, pageW - margin, footerY);
  doc.text("Approved By", pageW - margin - 140, footerY + 12);

  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(
    `Generated ${new Date().toLocaleString()}${invoice ? ` · Linked Invoice ${invoice.invoice_no}` : ""}`,
    margin,
    doc.internal.pageSize.getHeight() - 24,
  );

  doc.save(`${bill.bill_no}.pdf`);
}
