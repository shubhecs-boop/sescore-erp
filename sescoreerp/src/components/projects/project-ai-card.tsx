import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Bot, Loader2, Send, Sparkles } from "lucide-react";
import { sendCopilotMessage } from "@/lib/ai-copilot.functions";
import { canSee, fmtCr, type ProjectMetrics, type ProjectView } from "@/lib/project-dashboard";
import { toast } from "sonner";
import { HelpTip } from "@/components/projects/help-tip";
import { useLang } from "@/lib/project-i18n";

const PROMPTS: { label: string; hi: string; q: string; qHi: string; views: ProjectView[] }[] = [
  { label: "Project health summary", hi: "प्रोजेक्ट की स्थिति", q: "Give me a concise health summary of this project and the top 3 things I should act on.", qHi: "इस प्रोजेक्ट की स्थिति संक्षेप में बताओ और 3 सबसे ज़रूरी काम बताओ। जवाब हिंदी में दो।", views: ["exec", "pm", "finance", "site"] },
  { label: "Why is progress behind plan?", hi: "काम पीछे क्यों है?", q: "Compare physical progress with time elapsed and planned milestones. Why is progress behind (or ahead) and what are likely causes?", qHi: "प्रगति और बीते समय की तुलना करो। काम पीछे (या आगे) क्यों है, संभावित कारण क्या हैं? जवाब हिंदी में दो।", views: ["exec", "pm", "site"] },
  { label: "Budget utilization", hi: "बजट का हाल", q: "Analyse budget vs actual and committed cost. Where is the overrun exposure and what should finance watch?", qHi: "बजट बनाम असली और कमिटेड खर्च समझाओ। कहाँ बजट बढ़ने का खतरा है? जवाब हिंदी में दो।", views: ["exec", "pm", "finance"] },
  { label: "Cash position", hi: "पैसे की स्थिति", q: "Summarise billing, collections, retention and overdue receivables. What is the cash position and recommended follow-ups?", qHi: "बिलिंग, कलेक्शन, रिटेंशन और बकाया का सार दो। कैश की स्थिति क्या है और किससे फॉलो-अप करें? जवाब हिंदी में दो।", views: ["exec", "finance"] },
  { label: "Upcoming risks", hi: "आने वाले रिस्क", q: "List the upcoming risks for the next 30 days ranked by impact, with a mitigation for each.", qHi: "अगले 30 दिनों के रिस्क असर के हिसाब से बताओ, हर एक का उपाय भी। जवाब हिंदी में दो।", views: ["exec", "pm", "finance", "site"] },
  { label: "Site priorities today", hi: "आज साइट पर क्या ज़रूरी", q: "Based on open snags, RFIs, NCRs, permits and manpower, what should the site team prioritise today?", qHi: "खुले स्नैग, RFI, NCR, परमिट और मैनपावर देखकर बताओ आज साइट टीम को क्या पहले करना चाहिए। जवाब हिंदी में दो।", views: ["pm", "site"] },
];

/** Builds the compact context block sent with every question (only data the viewer may see). */
function buildContext(project: any, m: ProjectMetrics, view: ProjectView): string {
  const lines: string[] = [
    `Project: ${project.name} (${project.project_code ?? "no code"}) · status ${project.status} · client ${project.clients?.name ?? "internal"}`,
    `Schedule: start ${project.start_date ?? "?"} end ${project.end_date ?? "?"} · physical ${m.physicalPct}% vs time ${m.timePct}% · days remaining ${m.daysRemaining ?? "?"} · health ${m.health}`,
    `Milestones: ${m.milestones.completed}/${m.milestones.total} complete, ${m.milestones.delayed} delayed${m.milestones.next ? ` · next: ${m.milestones.next.name} (${m.milestones.next.target_date ?? "no date"})` : ""}`,
  ];
  if (canSee(view, "financeKpis")) {
    lines.push(`Commercial: contract ${fmtCr(m.contractValue)} · budget ${m.approvedBudget == null ? "not set" : fmtCr(m.approvedBudget)} · actual ${fmtCr(m.actualExpense)} (material ${fmtCr(m.materialCost)}, subcontract ${fmtCr(m.subcontractCost)}, equipment ${fmtCr(m.equipmentCost)}) · committed ${fmtCr(m.committedCost)} · remaining ${fmtCr(m.remainingBudget)}`);
    lines.push(`Billing: gross billed ${fmtCr(m.grossBilled)} (${m.billingPct.toFixed(0)}% of contract) · retention held ${fmtCr(m.retentionHeld)} · invoiced ${fmtCr(m.invoicedTotal)} · collected ${fmtCr(m.collected)} (${m.collectionPct.toFixed(0)}%) · overdue ${fmtCr(m.overdueReceivables)}`);
    lines.push(`Subcontract: ${m.wo.active} active WOs worth ${fmtCr(m.wo.value)} · SC certified ${fmtCr(m.wo.scCertified)} · paid ${fmtCr(m.wo.scPaid)} · back-charges ${fmtCr(m.wo.backCharges)}`);
    lines.push(`Procurement: ${m.procurement.openPos} open POs (${fmtCr(m.procurement.poValue)}) · ${m.procurement.indentsPending} indents pending · ${m.procurement.invoicesUnpaid} vendor invoices unpaid`);
  }
  if (canSee(view, "siteKpis")) {
    lines.push(`Site: manpower today ${m.manpowerToday} (7d avg ${m.manpowerAvg7}) · DSR pending approval ${m.dsrPendingApproval}${m.dsrMissingToday ? " · today's DSR missing" : ""} · open snags ${m.openSnags} · open RFIs ${m.openRfis} · open NCRs ${m.openNcrs} · open incidents ${m.openIncidents} · active permits ${m.activePermits}`);
  }
  if (m.actions.length) lines.push(`Pending actions: ${m.actions.slice(0, 6).map((a) => a.title).join("; ")}`);
  if (m.risks.length) lines.push(`Detected risks: ${m.risks.slice(0, 6).map((r) => `${r.title} [${r.level}]`).join("; ")}`);
  return lines.join("\n");
}

export function ProjectAiCard({ project, metrics, view }: { project: any; metrics: ProjectMetrics; view: ProjectView }) {
  const send = useServerFn(sendCopilotMessage);
  const { lang, t } = useLang();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [convId, setConvId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setAsked(question);
    try {
      const message = `You are the project assistant for a construction ERP. Answer briefly in markdown using ONLY the live data below.\n\n<project_data>\n${buildContext(project, metrics, view)}\n</project_data>\n\nQuestion: ${question}`;
      // Handler returns { conversation_id, content } — see sendCopilotMessage in ai-copilot.functions.ts
      const r: any = await send({ data: { conversation_id: convId, message, related_table: "projects", related_id: project.id } });
      if (r?.conversation_id) setConvId(r.conversation_id);
      setAnswer(r?.content ?? "No answer returned.");
      setQ("");
    } catch (e: any) {
      toast.error(e?.message ?? "AI assistant unavailable");
    } finally {
      setBusy(false);
    }
  }

  const prompts = PROMPTS.filter((p) => p.views.includes(view));

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" /> {t("AI Project Assistant")}
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">Beta</Badge>
          <HelpTip k="ai" />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 flex-1 flex flex-col">
        <div className="relative">
          <Sparkles className="absolute left-3 top-3 h-4 w-4 text-primary pointer-events-none" />
          <Textarea
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }}
            placeholder={t("Ask about this project…")}
            rows={2}
            className="pl-9 resize-none text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {prompts.map((p) => (
            <Button key={p.label} size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={() => ask(lang === "hi" ? p.qHi : p.q)}>{lang === "hi" ? p.hi : p.label}</Button>
          ))}
        </div>
        {(asked || busy) && (
          <div className="rounded-md border bg-muted/30 p-3 text-sm flex-1 min-h-[72px]">
            {asked && <div className="text-[11px] text-muted-foreground mb-1.5 line-clamp-1">Q: {asked}</div>}
            {busy ? (
              <div className="flex items-center gap-2 text-muted-foreground text-xs"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Analysing live project data…</div>
            ) : answer ? (
              <div className="prose prose-sm dark:prose-invert max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"><ReactMarkdown>{answer}</ReactMarkdown></div>
            ) : null}
          </div>
        )}
        <div className="flex justify-end mt-auto">
          <Button size="sm" onClick={() => ask(q)} disabled={busy || !q.trim()}>
            {busy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1" />} {t("Ask")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
