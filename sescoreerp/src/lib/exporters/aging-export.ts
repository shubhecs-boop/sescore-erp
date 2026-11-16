import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";

export interface SheetSpec {
  name: string;
  columns: string[];
  rows: (string | number | null)[][];
  totalsRow?: (string | number | null)[];
}

export function exportToExcel(filename: string, sheets: SheetSpec[]) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const data: (string | number | null)[][] = [s.columns, ...s.rows];
    if (s.totalsRow) data.push(s.totalsRow);
    const ws = XLSX.utils.aoa_to_sheet(data);
    // Auto width
    const colWidths = s.columns.map((c, i) => {
      const maxLen = Math.max(
        c.length,
        ...s.rows.map((r) => String(r[i] ?? "").length),
      );
      return { wch: Math.min(Math.max(maxLen + 2, 10), 50) };
    });
    ws["!cols"] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}

export function exportToPdf(
  filename: string,
  title: string,
  columns: string[],
  rows: (string | number | null)[][],
  meta?: { filter?: string },
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("SES Projects Pvt Ltd", 40, 40);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(title, 40, 58);
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Generated ${format(new Date(), "dd MMM yyyy HH:mm")}`, pageWidth - 40, 40, { align: "right" });
  if (meta?.filter) doc.text(`Filter: ${meta.filter}`, pageWidth - 40, 54, { align: "right" });
  doc.setTextColor(0);

  autoTable(doc, {
    startY: 75,
    head: [columns],
    body: rows.map((r) => r.map((c) => (c == null ? "" : String(c)))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [225, 37, 43], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 248, 248] },
    margin: { left: 40, right: 40 },
    didDrawPage: (data) => {
      const pageCount = (doc as any).internal.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 40,
        doc.internal.pageSize.getHeight() - 20,
        { align: "right" },
      );
    },
  });

  doc.save(filename);
}

export const fmtDate = (d: string | null | undefined) =>
  d ? format(new Date(d), "dd MMM yyyy") : "";

export const todayStamp = () => format(new Date(), "yyyy-MM-dd");
