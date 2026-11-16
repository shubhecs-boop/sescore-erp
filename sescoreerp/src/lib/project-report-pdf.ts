import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { format } from "date-fns";
import { canSee, fmtCr, type ProjectBundle, type ProjectMetrics, type ProjectView } from "@/lib/project-dashboard";

/** One-page-ish project status report. Finance rows are included only for views that may see them. */
export function downloadProjectReportPdf(b: ProjectBundle, m: ProjectMetrics, view: ProjectView) {
  const p = b.project;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const marginX = 40;
  let y = 48;

  doc.setFont("helvetica", "bold").setFontSize(16);
  doc.text("Project Status Report", marginX, y);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(110);
  doc.text(`Generated ${format(new Date(), "dd MMM yyyy HH:mm")}`, W - marginX, y, { align: "right" });
  y += 22;
  doc.setTextColor(20).setFontSize(13).setFont("helvetica", "bold");
  doc.text(p.name, marginX, y);
  y += 16;
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(80);
  doc.text(
    [p.project_code, p.clients?.name ?? "Internal", p.location, `Status: ${String(p.status).replace("_", " ")}`]
      .filter(Boolean).join("  ·  "),
    marginX, y,
  );
  y += 14;
  doc.text(`Start ${p.start_date ?? "—"}   ·   Planned completion ${p.end_date ?? "—"}   ·   PM ${b.pm?.full_name ?? "—"}`, marginX, y);
  y += 10;

  const schedule: [string, string][] = [
    ["Physical progress", `${m.physicalPct}%`],
    ["Time elapsed", `${m.timePct}%`],
    ["Days remaining", m.daysRemaining == null ? "—" : m.daysRemaining < 0 ? `${Math.abs(m.daysRemaining)} days overdue` : `${m.daysRemaining}`],
    ["Milestones", `${m.milestones.completed} / ${m.milestones.total} complete · ${m.milestones.delayed} delayed`],
    ["Health", m.health.replace("_", " ")],
  ];
  const finance: [string, string][] = canSee(view, "financeKpis") ? [
    ["Contract value", fmtCr(m.contractValue)],
    ["Approved budget", m.approvedBudget == null ? "Not set" : fmtCr(m.approvedBudget)],
    ["Actual expense", fmtCr(m.actualExpense)],
    ["Committed cost", fmtCr(m.committedCost)],
    ["Remaining budget", fmtCr(m.remainingBudget)],
    ["Billed (gross)", `${fmtCr(m.grossBilled)} (${m.billingPct.toFixed(0)}% of contract)`],
    ["Collected", `${fmtCr(m.collected)} (${m.collectionPct.toFixed(0)}% of invoiced)`],
    ["Retention held", fmtCr(m.retentionHeld)],
    ["Overdue receivables", fmtCr(m.overdueReceivables)],
  ] : [];
  const site: [string, string][] = canSee(view, "siteKpis") ? [
    ["Manpower (latest DSR)", String(m.manpowerToday)],
    ["Open snags / RFIs / NCRs", `${m.openSnags} / ${m.openRfis} / ${m.openNcrs}`],
    ["Open HSE incidents", String(m.openIncidents)],
    ["Active permits", String(m.activePermits)],
    ["DSRs awaiting approval", String(m.dsrPendingApproval)],
  ] : [];

  autoTable(doc, {
    startY: y + 8,
    head: [["Schedule", ""]],
    body: schedule,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [225, 37, 43] },
    columnStyles: { 0: { cellWidth: 180, fontStyle: "bold" } },
    margin: { left: marginX, right: marginX },
  });
  y = (doc as any).lastAutoTable.finalY + 12;

  if (finance.length) {
    autoTable(doc, {
      startY: y, head: [["Commercial", ""]], body: finance, theme: "grid",
      styles: { fontSize: 9, cellPadding: 4 }, headStyles: { fillColor: [43, 43, 45] },
      columnStyles: { 0: { cellWidth: 180, fontStyle: "bold" } }, margin: { left: marginX, right: marginX },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }
  if (site.length) {
    autoTable(doc, {
      startY: y, head: [["Site", ""]], body: site, theme: "grid",
      styles: { fontSize: 9, cellPadding: 4 }, headStyles: { fillColor: [43, 43, 45] },
      columnStyles: { 0: { cellWidth: 180, fontStyle: "bold" } }, margin: { left: marginX, right: marginX },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }

  if (b.milestones.length) {
    autoTable(doc, {
      startY: y,
      head: [["Milestone", "Weight", "Target", "Complete", "Status"]],
      body: b.milestones.map((ms: any) => [ms.name, `${Number(ms.weightage_pct || 0)}%`, ms.target_date ?? "—", `${Number(ms.completion_pct || 0)}%`, String(ms.status ?? "").replace("_", " ")]),
      theme: "striped", styles: { fontSize: 8.5, cellPadding: 3.5 }, headStyles: { fillColor: [225, 37, 43] },
      margin: { left: marginX, right: marginX },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }

  if (m.actions.length) {
    autoTable(doc, {
      startY: y,
      head: [["Management action", "Priority", "Detail"]],
      body: m.actions.slice(0, 10).map((a) => [a.title, a.severity, a.detail]),
      theme: "striped", styles: { fontSize: 8.5, cellPadding: 3.5 }, headStyles: { fillColor: [43, 43, 45] },
      columnStyles: { 1: { cellWidth: 60 } }, margin: { left: marginX, right: marginX },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }

  if (m.risks.length) {
    autoTable(doc, {
      startY: y,
      head: [["Risk", "Prob", "Impact", "Score", "Level", "Detail"]],
      body: m.risks.slice(0, 10).map((r) => [r.title, String(r.probability), String(r.impact), String(r.score), r.level, r.detail]),
      theme: "striped", styles: { fontSize: 8.5, cellPadding: 3.5 }, headStyles: { fillColor: [43, 43, 45] },
      columnStyles: { 1: { cellWidth: 36 }, 2: { cellWidth: 44 }, 3: { cellWidth: 40 }, 4: { cellWidth: 50 } },
      margin: { left: marginX, right: marginX },
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(140);
    doc.text(`SES Projects · ${p.name} · Page ${i} of ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }
  doc.save(`${(p.project_code || p.name).replace(/[^\w-]+/g, "_")}_status_report.pdf`);
}
