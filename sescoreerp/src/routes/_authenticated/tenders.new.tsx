import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { aiAnalyzeTender } from "@/lib/tenders.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/tenders/new")({
  component: NewTender,
});

function NewTender() {
  const nav = useNavigate();
  const analyze = useServerFn(aiAnalyzeTender);
  const [busy, setBusy] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);

  async function runAnalyze(payload: { text?: string; url?: string }) {
    setBusy(true); setAnalysis(null);
    try {
      const r = await analyze({ data: payload });
      if ("ok" in r && r.ok) {
        setAnalysis(r.analysis);
        toast.success("AI extracted tender details — review & save.");
      } else {
        toast.error(("error" in r && r.error) || "AI extraction failed");
      }
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  async function save(form: any) {
    const { data, error } = await supabase.from("tenders").insert({
      title: form.title,
      tender_no_external: form.tender_no_external || null,
      estimated_value: form.estimated_value ? Number(form.estimated_value) : null,
      emd_amount: form.emd_amount ? Number(form.emd_amount) : null,
      tender_fee: form.tender_fee ? Number(form.tender_fee) : null,
      bid_security: form.bid_security ? Number(form.bid_security) : null,
      submission_deadline: form.submission_deadline || null,
      pre_bid_date: form.pre_bid_date || null,
      publish_date: form.publish_date || null,
      category: form.category || null,
      location: form.location || null,
      portal: form.portal || null,
      portal_url: form.portal_url || null,
      ai_summary: form.summary || null,
      ai_scope: form.scope || null,
      ai_eligibility_score: form.ai_eligibility_score ?? null,
      ai_win_probability: form.ai_win_probability ?? null,
      eligibility_json: form.eligibility ?? null,
      documents_required_json: form.documents_required ?? null,
      ai_red_flags: form.red_flags ?? [],
      status: "identified",
      notify_emails: form.notify_emails
        ? String(form.notify_emails).split(",").map((s: string) => s.trim()).filter(Boolean)
        : [],
      last_ai_analyzed_at: form._aiUsed ? new Date().toISOString() : null,
    }).select().single();
    if (error) { toast.error(error.message); return; }

    // Auto-instantiate workflow steps from default template for this tender type (or any default)
    try {
      const ttype = form.category || null;
      let tplQ = supabase.from("tender_workflow_templates").select("id, tender_type").eq("is_default", true).limit(5);
      const { data: tpls } = await tplQ;
      const chosen = (tpls ?? []).find(t => t.tender_type === ttype) ?? (tpls ?? []).find(t => !t.tender_type) ?? (tpls ?? [])[0];
      if (chosen) {
        const { data: tsteps } = await supabase
          .from("tender_workflow_template_steps")
          .select("*").eq("template_id", chosen.id).order("seq");
        if (tsteps?.length) {
          const now = Date.now();
          const rows = tsteps.map((s: any, i: number) => ({
            tender_id: data.id,
            template_step_id: s.id,
            step_name: s.name,
            sort_order: i + 1,
            status: "pending",
            assignee_role: s.role,
            requires_approval: s.requires_approval,
            sla_due_at: new Date(now + Number(s.sla_hours ?? 24) * 3600 * 1000).toISOString(),
          }));
          await supabase.from("tender_bid_workflow_steps").insert(rows);
        }
      }
    } catch (e) {
      console.warn("Template instantiation failed", e);
    }

    toast.success("Tender saved");
    nav({ to: "/tenders/$tenderId", params: { tenderId: data.id } });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">New Tender</h1>
        <p className="text-sm text-muted-foreground">Add manually, paste a URL, or let AI extract everything from a tender PDF / text.</p>
      </div>

      <Tabs defaultValue="ai">
        <TabsList>
          <TabsTrigger value="ai"><Sparkles className="h-4 w-4 mr-1" />AI Extract</TabsTrigger>
          <TabsTrigger value="url">From URL</TabsTrigger>
          <TabsTrigger value="manual">Manual</TabsTrigger>
        </TabsList>

        <TabsContent value="ai">
          <Card className="p-4 space-y-3">
            <p className="text-sm">Paste the tender notice text (RFP/BOQ/notice — copy from PDF):</p>
            <AITextForm onAnalyze={(text) => runAnalyze({ text })} busy={busy} />
            {analysis && <AnalysisReview analysis={analysis} onSave={(f) => save({ ...f, _aiUsed: true })} />}
          </Card>
        </TabsContent>

        <TabsContent value="url">
          <Card className="p-4 space-y-3">
            <p className="text-sm">Paste a public tender URL — Firecrawl will fetch + AI will extract:</p>
            <AIUrlForm onAnalyze={(url) => runAnalyze({ url })} busy={busy} />
            {analysis && <AnalysisReview analysis={analysis} onSave={(f) => save({ ...f, _aiUsed: true })} />}
          </Card>
        </TabsContent>

        <TabsContent value="manual">
          <ManualForm onSave={save} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AITextForm({ onAnalyze, busy }: { onAnalyze: (t: string) => void; busy: boolean }) {
  const [text, setText] = useState("");
  return (
    <div className="space-y-2">
      <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste tender text here..." />
      <Button onClick={() => onAnalyze(text)} disabled={busy || text.length < 100}>
        {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
        Analyze with AI
      </Button>
    </div>
  );
}

function AIUrlForm({ onAnalyze, busy }: { onAnalyze: (u: string) => void; busy: boolean }) {
  const [url, setUrl] = useState("");
  return (
    <div className="flex gap-2">
      <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
      <Button onClick={() => onAnalyze(url)} disabled={busy || !url}>
        {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
        Fetch & Analyze
      </Button>
    </div>
  );
}

function AnalysisReview({ analysis, onSave }: { analysis: any; onSave: (f: any) => void }) {
  const [f, setF] = useState({ ...analysis });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex items-center gap-3">
        <div className="text-sm font-medium">AI confidence</div>
        <div className="flex gap-3 text-sm">
          <span>Eligibility: <b>{analysis.ai_eligibility_score}%</b></span>
          <span>Win prob: <b>{analysis.ai_win_probability}%</b></span>
        </div>
      </div>
      <FormGrid f={f} set={set} />
      {analysis.red_flags?.length > 0 && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm">
          <div className="font-medium text-rose-700 mb-1">Red flags</div>
          <ul className="list-disc pl-5 text-rose-700">{analysis.red_flags.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      <Button onClick={() => onSave(f)}>Save Tender</Button>
    </div>
  );
}

function ManualForm({ onSave }: { onSave: (f: any) => void }) {
  const [f, setF] = useState<any>({ title: "" });
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  return (
    <Card className="p-4 space-y-3">
      <FormGrid f={f} set={set} />
      <Button onClick={() => onSave(f)} disabled={!f.title}>Save Tender</Button>
    </Card>
  );
}

function FormGrid({ f, set }: { f: any; set: (k: string, v: any) => void }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <Field label="Title *"><Input value={f.title ?? ""} onChange={(e) => set("title", e.target.value)} /></Field>
      <Field label="Tender No"><Input value={f.tender_no_external ?? ""} onChange={(e) => set("tender_no_external", e.target.value)} /></Field>
      <Field label="Portal"><Input value={f.portal ?? ""} onChange={(e) => set("portal", e.target.value)} /></Field>
      <Field label="Portal URL"><Input value={f.portal_url ?? ""} onChange={(e) => set("portal_url", e.target.value)} /></Field>
      <Field label="Category"><Input value={f.category ?? ""} onChange={(e) => set("category", e.target.value)} /></Field>
      <Field label="Location"><Input value={f.location ?? ""} onChange={(e) => set("location", e.target.value)} /></Field>
      <Field label="Estimated Value (₹)"><Input type="number" value={f.estimated_value ?? ""} onChange={(e) => set("estimated_value", e.target.value)} /></Field>
      <Field label="EMD (₹)"><Input type="number" value={f.emd_amount ?? ""} onChange={(e) => set("emd_amount", e.target.value)} /></Field>
      <Field label="Tender Fee (₹)"><Input type="number" value={f.tender_fee ?? ""} onChange={(e) => set("tender_fee", e.target.value)} /></Field>
      <Field label="Bid Security (₹)"><Input type="number" value={f.bid_security ?? ""} onChange={(e) => set("bid_security", e.target.value)} /></Field>
      <Field label="Publish Date"><Input type="date" value={f.publish_date ?? ""} onChange={(e) => set("publish_date", e.target.value)} /></Field>
      <Field label="Pre-bid Date"><Input type="datetime-local" value={(f.pre_bid_date ?? "").slice(0,16)} onChange={(e) => set("pre_bid_date", e.target.value)} /></Field>
      <Field label="Submission Deadline"><Input type="datetime-local" value={(f.submission_deadline ?? "").slice(0,16)} onChange={(e) => set("submission_deadline", e.target.value)} /></Field>
      <div className="sm:col-span-2"><Field label="Scope / Summary"><Textarea rows={4} value={f.summary ?? f.scope ?? ""} onChange={(e) => set("summary", e.target.value)} /></Field></div>
      <div className="sm:col-span-2"><Field label="Notify Emails (comma-separated)"><Input value={f.notify_emails ?? ""} placeholder="bids@company.com, director@company.com" onChange={(e) => set("notify_emails", e.target.value)} /></Field></div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (<label className="block"><div className="text-xs font-medium mb-1">{label}</div>{children}</label>);
}
