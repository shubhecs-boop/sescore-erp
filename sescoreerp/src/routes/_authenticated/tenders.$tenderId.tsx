import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { aiTenderInsight, aiExtractDocText } from "@/lib/tenders.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ArrowLeft, Sparkles, Loader2, ExternalLink, Plus, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { AssistantTab } from "@/components/tenders/AssistantTab";
import { EligibilityTab } from "@/components/tenders/EligibilityTab";
import { WorkflowTab } from "@/components/tenders/WorkflowTab";
import { BidPackTab } from "@/components/tenders/BidPackTab";
import { SubmissionTab } from "@/components/tenders/SubmissionTab";
import { CompetitorsTab } from "@/components/tenders/CompetitorsTab";
import { BidFormTab } from "@/components/tenders/BidFormTab";
import { CostingSheetTab } from "@/components/tenders/CostingSheetTab";
import { BidPortalTab } from "@/components/tenders/BidPortalTab";
import { DesignFlowWorkbench } from "@/components/design-flow/DesignFlowWorkbench";

export const Route = createFileRoute("/_authenticated/tenders/$tenderId")({
  component: TenderDetail,
});

function TenderDetail() {
  const { tenderId } = Route.useParams();
  const [t, setT] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [emd, setEmd] = useState<any[]>([]);
  const [oem, setOem] = useState<any[]>([]);
  const [queries, setQueries] = useState<any[]>([]);
  const [boqs, setBoqs] = useState<any[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const insight = useServerFn(aiTenderInsight);

  async function load() {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase.from("tenders").select("*").eq("id", tenderId).maybeSingle();
    if (error) { setLoadError(error.message); setLoading(false); return; }
    if (!data) { setLoadError("Tender not found or you do not have access to it."); setLoading(false); return; }
    setT(data);
    const [{ data: d }, { data: m }, { data: e }, { data: o }, { data: q }, { data: b }] = await Promise.all([
      supabase.from("tender_documents").select("*").eq("tender_id", tenderId).order("created_at", { ascending: false }),
      supabase.from("tender_milestones").select("*").eq("tender_id", tenderId).order("due_date"),
      supabase.from("tender_emd_bg").select("*").eq("tender_id", tenderId).order("validity_date"),
      supabase.from("tender_oem_compliance").select("*").eq("tender_id", tenderId).order("sl_no"),
      supabase.from("tender_queries").select("*").eq("tender_id", tenderId).order("raised_on", { ascending: false }),
      supabase.from("boqs").select("*, boq_comparisons(*)").eq("tender_id", tenderId),
    ]);
    setDocs(d ?? []); setMilestones(m ?? []); setEmd(e ?? []); setOem(o ?? []); setQueries(q ?? []); setBoqs(b ?? []);
    setLoading(false);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function runAi() {
    setAiBusy(true);
    try { await insight({ data: { tender_id: tenderId } }); await load(); toast.success("AI insight refreshed"); }
    catch (e: any) { toast.error(e.message); }
    finally { setAiBusy(false); }
  }

  async function setStatus(s: string) {
    const { error } = await supabase.from("tenders").update({ status: s as any }).eq("id", tenderId);
    if (error) toast.error(error.message); else { toast.success("Status updated"); load(); }
  }

  async function saveNotifyEmails(csv: string) {
    const arr = csv.split(",").map((s) => s.trim()).filter(Boolean);
    const { error } = await supabase.from("tenders").update({ notify_emails: arr } as any).eq("id", tenderId);
    if (error) toast.error(error.message); else { toast.success("Notification recipients saved"); load(); }
  }

  if (loading && !t) return <div className="p-6 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading tender…</div>;
  if (loadError || !t) return (
    <div className="p-6 space-y-3">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back to tenders</Link></Button>
      <Card className="p-6 text-center space-y-2">
        <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
        <h2 className="text-lg font-semibold">Unable to open tender</h2>
        <p className="text-sm text-muted-foreground">{loadError ?? "This tender no longer exists."}</p>
      </Card>
    </div>
  );


  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild><Link to="/tenders"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link></Button>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t.title}</h1>
          <div className="flex flex-wrap gap-2 mt-2 text-sm text-muted-foreground">
            {t.tender_no_external && <span>#{t.tender_no_external}</span>}
            {t.portal && <Badge variant="outline">{t.portal}</Badge>}
            <Badge>{t.status}</Badge>
            {t.portal_url && <a href={t.portal_url} target="_blank" rel="noreferrer" className="inline-flex items-center text-primary hover:underline">Open <ExternalLink className="h-3 w-3 ml-0.5" /></a>}
          </div>
        </div>
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={t.status} onChange={(e) => setStatus(e.target.value)}>
          {["identified","reviewing","bidding","submitted","won","lost","dropped"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="rounded-lg border bg-card p-3">
        <div className="text-xs font-medium mb-1.5 text-muted-foreground">Email notifications — recipients for this tender</div>
        <div className="flex gap-2">
          <input
            className="flex-1 h-9 rounded-md border bg-background px-2 text-sm"
            defaultValue={(t.notify_emails ?? []).join(", ")}
            placeholder="bids@company.com, director@company.com"
            onBlur={(e) => { if (e.target.value !== (t.notify_emails ?? []).join(", ")) saveNotifyEmails(e.target.value); }}
          />
        </div>
        <p className="text-[11px] text-muted-foreground mt-1">Emails listed here receive an alert whenever this tender is created. Global default recipients can be set in Admin → Branding.</p>
      </div>


      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Estimated Value" value={t.estimated_value ? `₹${Number(t.estimated_value).toLocaleString("en-IN")}` : "—"} />
        <Stat label="EMD" value={t.emd_amount ? `₹${Number(t.emd_amount).toLocaleString("en-IN")}` : "—"} />
        <Stat label="Eligibility" value={t.ai_eligibility_score != null ? `${t.ai_eligibility_score}%` : "—"} accent={t.ai_eligibility_score} />
        <Stat label="Win Prob" value={t.ai_win_probability != null ? `${t.ai_win_probability}%` : "—"} accent={t.ai_win_probability} />
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="assistant">AI Assistant</TabsTrigger>
          <TabsTrigger value="ai">AI Insights</TabsTrigger>
          <TabsTrigger value="eligibility">Eligibility</TabsTrigger>
          <TabsTrigger value="designflow">Design Inputs (A–B)</TabsTrigger>
          <TabsTrigger value="workflow">Workflow</TabsTrigger>
          <TabsTrigger value="bidform">Bid Form</TabsTrigger>
          <TabsTrigger value="costing">Costing Sheet</TabsTrigger>
          <TabsTrigger value="bidportal">Vendor Bids</TabsTrigger>
          <TabsTrigger value="bidpack">Bid Pack</TabsTrigger>
          <TabsTrigger value="submission">Submission &amp; Outcome</TabsTrigger>
          <TabsTrigger value="docs">Documents ({docs.length})</TabsTrigger>
          <TabsTrigger value="milestones">Pre-bid & Milestones ({milestones.length})</TabsTrigger>
          <TabsTrigger value="prequal">Pre-qualification</TabsTrigger>
          <TabsTrigger value="emd">EMD/BG ({emd.length})</TabsTrigger>
          <TabsTrigger value="oem">OEM Compliance ({oem.length})</TabsTrigger>
          <TabsTrigger value="queries">Queries ({queries.length})</TabsTrigger>
          <TabsTrigger value="boq">BOQ Compare ({boqs.length})</TabsTrigger>
          <TabsTrigger value="competitors">Competitors</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <Card className="p-4 space-y-3">
            <Row label="Category" value={t.category} />
            <Row label="Location" value={t.location} />
            <Row label="Publish" value={t.publish_date} />
            <Row label="Pre-bid" value={t.pre_bid_date && format(new Date(t.pre_bid_date), "dd MMM yyyy HH:mm")} />
            <Row label="Submission" value={t.submission_deadline && format(new Date(t.submission_deadline), "dd MMM yyyy HH:mm")} />
            <Row label="Scope" value={t.ai_scope ?? t.notes} />
          </Card>
        </TabsContent>

        <TabsContent value="ai">
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-medium flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" />AI Strategy Insight</h3>
              <Button size="sm" onClick={runAi} disabled={aiBusy}>
                {aiBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}
                {t.ai_summary ? "Refresh" : "Generate"}
              </Button>
            </div>
            {t.ai_summary ? <p className="text-sm whitespace-pre-wrap">{t.ai_summary}</p> : <p className="text-sm text-muted-foreground">No insight yet. Click Generate.</p>}
            {Array.isArray(t.ai_red_flags) && t.ai_red_flags.length > 0 && (
              <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm">
                <div className="font-medium text-rose-700 mb-1">Red flags</div>
                <ul className="list-disc pl-5 text-rose-700">{t.ai_red_flags.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            {t.last_ai_analyzed_at && <div className="text-xs text-muted-foreground">Last analyzed {format(new Date(t.last_ai_analyzed_at), "dd MMM yyyy HH:mm")}</div>}
          </Card>
        </TabsContent>

        <TabsContent value="assistant"><AssistantTab tenderId={tenderId} /></TabsContent>

        <TabsContent value="designflow">
          <DesignFlowWorkbench tenderId={tenderId} flowName={t.title} tenderOnly />
        </TabsContent>

        <TabsContent value="docs"><DocsTab tenderId={tenderId} items={docs} reload={load} /></TabsContent>

        <TabsContent value="milestones"><MilestonesTab tenderId={tenderId} items={milestones} reload={load} /></TabsContent>

        <TabsContent value="eligibility">
          <div className="space-y-3">
            <EligibilityTab tenderId={tenderId} />
            {(Array.isArray(t.eligibility_json) && t.eligibility_json.length > 0) || (Array.isArray(t.documents_required_json) && t.documents_required_json.length > 0) ? (
              <Card className="p-4 space-y-3 text-sm">
                {Array.isArray(t.eligibility_json) && t.eligibility_json.length > 0 && (
                  <div>
                    <div className="font-medium mb-1 text-xs text-muted-foreground uppercase">From AI extraction</div>
                    <ul className="list-disc pl-5">{t.eligibility_json.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul>
                  </div>
                )}
                {Array.isArray(t.documents_required_json) && t.documents_required_json.length > 0 && (
                  <div>
                    <div className="font-medium mb-1 text-xs text-muted-foreground uppercase">Documents required</div>
                    <ul className="list-disc pl-5">{t.documents_required_json.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul>
                  </div>
                )}
              </Card>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="workflow"><WorkflowTab tenderId={tenderId} submissionDeadline={t.submission_deadline} /></TabsContent>
        <TabsContent value="bidpack"><BidPackTab tenderId={tenderId} tender={t} /></TabsContent>
        <TabsContent value="bidform">
          <BidFormTab
            tenderId={tenderId}
            category={(t as any).category ?? null}
            templateId={(t as any).template_id ?? null}
            initialData={((t as any).bid_form_data ?? {}) as Record<string, unknown>}
          />
        </TabsContent>
        <TabsContent value="costing">
          <CostingSheetTab
            tenderId={tenderId}
            category={(t as any).category ?? null}
            templateId={(t as any).template_id ?? null}
            estimatedValue={(t as any).estimated_value ?? null}
            initialData={(t as any).costing_data ?? []}
          />
        </TabsContent>
        <TabsContent value="bidportal"><BidPortalTab tenderId={tenderId} /></TabsContent>
        <TabsContent value="submission"><SubmissionTab tenderId={tenderId} tender={t} reload={load} /></TabsContent>

        <TabsContent value="prequal">
          <Card className="p-4 space-y-3 text-sm">
            <div className="font-medium">Pre-qualification requirements</div>
            {renderPrequal(t.pre_qualification_json)}
          </Card>
        </TabsContent>

        <TabsContent value="emd"><EmdTab tenderId={tenderId} items={emd} reload={load} /></TabsContent>
        <TabsContent value="oem"><OemTab tenderId={tenderId} items={oem} reload={load} /></TabsContent>
        <TabsContent value="queries"><QueriesTab tenderId={tenderId} items={queries} reload={load} /></TabsContent>
        <TabsContent value="boq"><BoqCompareTab tenderId={tenderId} boqs={boqs} reload={load} /></TabsContent>

        <TabsContent value="competitors">
          <CompetitorsTab tenderId={tenderId} tender={t} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: any; accent?: number | null }) {
  const color = accent == null ? "" : accent >= 70 ? "text-emerald-600" : accent >= 40 ? "text-amber-600" : "text-rose-600";
  return <Card className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className={`text-lg font-semibold ${color}`}>{value}</div></Card>;
}
function Row({ label, value }: { label: string; value: any }) {
  return <div className="grid grid-cols-3 gap-2 text-sm"><div className="text-muted-foreground">{label}</div><div className="col-span-2 whitespace-pre-wrap">{value || "—"}</div></div>;
}

function MilestonesTab({ tenderId, items, reload }: any) {
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ milestone_type: "pre_bid" });
  async function add() {
    if (!f.due_date) return toast.error("Date required");
    const { error } = await supabase.from("tender_milestones").insert({ ...f, tender_id: tenderId });
    if (error) return toast.error(error.message);
    setShow(false); setF({ milestone_type: "pre_bid" }); reload();
  }
  async function complete(id: string) {
    await supabase.from("tender_milestones").update({ completed_at: new Date().toISOString() }).eq("id", id); reload();
  }
  return (
    <Card className="p-4 space-y-3">
      <div className="flex justify-end"><Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Milestone</Button></div>
      {show && (
        <div className="grid sm:grid-cols-3 gap-2">
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.milestone_type} onChange={(e) => setF({ ...f, milestone_type: e.target.value })}>
            {["pre_bid","query","addendum","submission","opening","award"].map((x) => <option key={x} value={x}>{x.replace("_"," ")}</option>)}
          </select>
          <input type="datetime-local" className="h-9 rounded-md border bg-background px-2 text-sm" onChange={(e) => setF({ ...f, due_date: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Notes" onChange={(e) => setF({ ...f, notes: e.target.value })} />
          <Button size="sm" className="sm:col-span-3" onClick={add}>Save</Button>
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No milestones yet.</p> :
        <ul className="space-y-2 text-sm">{items.map((m: any) => (
          <li key={m.id} className="flex items-center justify-between border-b pb-2">
            <span className={m.completed_at ? "line-through text-muted-foreground" : ""}>
              <Badge variant="outline" className="mr-2">{m.milestone_type}</Badge>
              {format(new Date(m.due_date), "dd MMM yyyy HH:mm")} {m.notes && `— ${m.notes}`}
            </span>
            {!m.completed_at && <Button size="sm" variant="ghost" onClick={() => complete(m.id)}>Done</Button>}
          </li>
        ))}</ul>}
    </Card>
  );
}

function EmdTab({ tenderId, items, reload }: any) {
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ instrument_type: "EMD", status: "active" });
  async function add() {
    const { error } = await supabase.from("tender_emd_bg").insert({ ...f, tender_id: tenderId });
    if (error) return toast.error(error.message);
    setShow(false); setF({ instrument_type: "EMD", status: "active" }); reload();
  }
  return (
    <Card className="p-4 space-y-3">
      <div className="flex justify-end"><Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Instrument</Button></div>
      {show && (
        <div className="grid sm:grid-cols-3 gap-2">
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.instrument_type} onChange={(e) => setF({ ...f, instrument_type: e.target.value })}>
            <option value="EMD">EMD</option><option value="BG">BG</option><option value="PBG">PBG</option><option value="DD">DD</option>
          </select>
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Bank" onChange={(e) => setF({ ...f, bank_name: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Reference no" onChange={(e) => setF({ ...f, reference_no: e.target.value })} />
          <input type="number" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Amount" onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} />
          <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" onChange={(e) => setF({ ...f, issue_date: e.target.value })} />
          <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" onChange={(e) => setF({ ...f, validity_date: e.target.value })} />
          <Button size="sm" className="sm:col-span-3" onClick={add}>Save</Button>
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No EMD/BG instruments.</p> :
        <ul className="text-sm divide-y">{items.map((r: any) => (
          <li key={r.id} className="py-2 flex justify-between gap-3">
            <span><Badge variant="outline" className="mr-2">{r.instrument_type}</Badge>{r.bank_name} · {r.reference_no}</span>
            <span className="text-right text-muted-foreground">₹{Number(r.amount ?? 0).toLocaleString("en-IN")} · valid {r.validity_date ? format(new Date(r.validity_date), "dd MMM yyyy") : "—"}</span>
          </li>
        ))}</ul>}
    </Card>
  );
}

function OemTab({ tenderId, items, reload }: any) {
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ compliance: "pending" });
  async function add() {
    if (!f.item_description) return toast.error("Item required");
    const { error } = await supabase.from("tender_oem_compliance").insert({ ...f, tender_id: tenderId });
    if (error) return toast.error(error.message);
    setShow(false); setF({ compliance: "pending" }); reload();
  }
  async function setComp(id: string, c: string) {
    await supabase.from("tender_oem_compliance").update({ compliance: c }).eq("id", id); reload();
  }
  async function del(id: string) {
    await supabase.from("tender_oem_compliance").delete().eq("id", id); reload();
  }
  return (
    <Card className="p-4 space-y-3">
      <div className="flex justify-end"><Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Item</Button></div>
      {show && (
        <div className="grid sm:grid-cols-2 gap-2">
          <input className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-2" placeholder="Item description" onChange={(e) => setF({ ...f, item_description: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Required make" onChange={(e) => setF({ ...f, required_make: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Offered make" onChange={(e) => setF({ ...f, offered_make: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Model no" onChange={(e) => setF({ ...f, model_no: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Deviation remarks" onChange={(e) => setF({ ...f, deviation_remarks: e.target.value })} />
          <Button size="sm" className="sm:col-span-2" onClick={add}>Save</Button>
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No OEM compliance items.</p> :
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-muted/50"><tr><th className="text-left p-2">Item</th><th className="text-left p-2">Required</th><th className="text-left p-2">Offered</th><th className="text-left p-2">Model</th><th className="p-2">Status</th><th></th></tr></thead>
          <tbody>{items.map((r: any) => (
            <tr key={r.id} className="border-t">
              <td className="p-2">{r.item_description}</td>
              <td className="p-2">{r.required_make || "—"}</td>
              <td className="p-2">{r.offered_make || "—"}</td>
              <td className="p-2">{r.model_no || "—"}</td>
              <td className="p-2 text-center">
                <select className="h-7 rounded-md border bg-background text-xs" value={r.compliance} onChange={(e) => setComp(r.id, e.target.value)}>
                  <option value="pending">Pending</option><option value="yes">Yes</option><option value="no">No</option><option value="deviation">Deviation</option>
                </select>
              </td>
              <td className="p-2"><Button size="icon" variant="ghost" onClick={() => del(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button></td>
            </tr>
          ))}</tbody>
        </table></div>}
    </Card>
  );
}

function QueriesTab({ tenderId, items, reload }: any) {
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ query_type: "technical", status: "open" });
  async function add() {
    if (!f.query_text) return toast.error("Query text required");
    const { error } = await supabase.from("tender_queries").insert({ ...f, tender_id: tenderId });
    if (error) return toast.error(error.message);
    setShow(false); setF({ query_type: "technical", status: "open" }); reload();
  }
  async function respond(id: string, response: string) {
    await supabase.from("tender_queries").update({ response_text: response, responded_on: new Date().toISOString().slice(0,10), status: "responded" }).eq("id", id);
    reload();
  }
  return (
    <Card className="p-4 space-y-3">
      <div className="flex justify-end"><Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Query</Button></div>
      {show && (
        <div className="grid sm:grid-cols-3 gap-2">
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.query_type} onChange={(e) => setF({ ...f, query_type: e.target.value })}>
            <option value="technical">Technical</option><option value="commercial">Commercial</option><option value="legal">Legal</option><option value="pre_bid">Pre-bid</option>
          </select>
          <input type="date" className="h-9 rounded-md border bg-background px-2 text-sm" onChange={(e) => setF({ ...f, due_date: e.target.value })} />
          <textarea className="rounded-md border bg-background px-2 py-1 text-sm sm:col-span-3" rows={3} placeholder="Query text" onChange={(e) => setF({ ...f, query_text: e.target.value })} />
          <Button size="sm" className="sm:col-span-3" onClick={add}>Save</Button>
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No queries raised.</p> :
        <ul className="space-y-3">{items.map((q: any) => (
          <li key={q.id} className="border rounded-md p-3 text-sm">
            <div className="flex justify-between items-start gap-2">
              <div>
                <Badge variant="outline" className="mr-2">{q.query_type}</Badge>
                <Badge variant={q.status === "open" ? "default" : "secondary"}>{q.status}</Badge>
                <div className="mt-1 whitespace-pre-wrap">{q.query_text}</div>
              </div>
              <div className="text-xs text-muted-foreground shrink-0">{format(new Date(q.raised_on), "dd MMM")}</div>
            </div>
            {q.response_text ? (
              <div className="mt-2 pl-3 border-l-2 border-emerald-500 text-muted-foreground whitespace-pre-wrap">{q.response_text}</div>
            ) : (
              <div className="mt-2 flex gap-2">
                <input className="h-8 flex-1 rounded-md border bg-background px-2 text-sm" placeholder="Add response..." id={`r-${q.id}`} />
                <Button size="sm" variant="outline" onClick={() => {
                  const el = document.getElementById(`r-${q.id}`) as HTMLInputElement;
                  if (el?.value) respond(q.id, el.value);
                }}>Save</Button>
              </div>
            )}
          </li>
        ))}</ul>}
    </Card>
  );
}

function BoqCompareTab({ tenderId, boqs, reload }: any) {
  const [show, setShow] = useState<string | null>(null);
  const [f, setF] = useState<any>({});
  async function createBoq() {
    const title = prompt("BOQ title?"); if (!title) return;
    await supabase.from("boqs").insert({ tender_id: tenderId, title }); reload();
  }
  async function addQuote(boqId: string) {
    if (!f.vendor_name) return toast.error("Vendor name required");
    await supabase.from("boq_comparisons").insert({ boq_id: boqId, ...f });
    setShow(null); setF({}); reload();
  }
  async function selectQuote(id: string, boqId: string) {
    await supabase.from("boq_comparisons").update({ is_selected: false }).eq("boq_id", boqId);
    await supabase.from("boq_comparisons").update({ is_selected: true }).eq("id", id);
    reload();
  }
  return (
    <Card className="p-4 space-y-4">
      <div className="flex justify-between"><div className="text-sm text-muted-foreground">Compare vendor quotes per BOQ.</div><Button size="sm" onClick={createBoq}><Plus className="h-4 w-4 mr-1" />New BOQ</Button></div>
      {boqs.length === 0 && <p className="text-sm text-muted-foreground">No BOQs yet.</p>}
      {boqs.map((b: any) => {
        const quotes = b.boq_comparisons ?? [];
        const min = quotes.length ? Math.min(...quotes.map((q: any) => Number(q.total_quoted ?? 0))) : 0;
        return (
          <div key={b.id} className="border rounded-md p-3 space-y-2">
            <div className="flex justify-between items-center">
              <div><span className="font-medium">{b.title}</span> <span className="text-xs text-muted-foreground ml-2">v{b.version}</span></div>
              <Button size="sm" variant="outline" onClick={() => setShow(show === b.id ? null : b.id)}>Add Quote</Button>
            </div>
            {show === b.id && (
              <div className="grid sm:grid-cols-3 gap-2">
                <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Vendor name" onChange={(e) => setF({ ...f, vendor_name: e.target.value })} />
                <input type="number" className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Total quoted" onChange={(e) => setF({ ...f, total_quoted: Number(e.target.value) })} />
                <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Notes" onChange={(e) => setF({ ...f, notes: e.target.value })} />
                <Button size="sm" className="sm:col-span-3" onClick={() => addQuote(b.id)}>Save</Button>
              </div>
            )}
            {quotes.length > 0 && (
              <table className="w-full text-sm mt-2">
                <thead className="bg-muted/30"><tr><th className="text-left p-2">Vendor</th><th className="text-right p-2">Quoted</th><th className="text-right p-2">vs L1</th><th className="p-2">Notes</th><th></th></tr></thead>
                <tbody>{quotes.sort((a:any,b:any) => Number(a.total_quoted) - Number(b.total_quoted)).map((q: any) => {
                  const variance = min > 0 ? ((Number(q.total_quoted) - min) / min) * 100 : 0;
                  return (
                    <tr key={q.id} className={`border-t ${q.is_selected ? "bg-emerald-50" : ""}`}>
                      <td className="p-2">{q.vendor_name} {q.is_selected && <Badge className="ml-1 bg-emerald-600">Selected</Badge>}{Number(q.total_quoted) === min && !q.is_selected && <Badge variant="outline" className="ml-1">L1</Badge>}</td>
                      <td className="p-2 text-right tabular-nums">₹{Number(q.total_quoted ?? 0).toLocaleString("en-IN")}</td>
                      <td className="p-2 text-right tabular-nums">{variance.toFixed(1)}%</td>
                      <td className="p-2 text-xs text-muted-foreground">{q.notes}</td>
                      <td className="p-2">{!q.is_selected && <Button size="sm" variant="ghost" onClick={() => selectQuote(q.id, b.id)}>Select</Button>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            )}
          </div>
        );
      })}
    </Card>
  );
}

function renderPrequal(pq: any) {
  if (!pq) return <p className="text-muted-foreground">No pre-qualification data captured.</p>;
  if (Array.isArray(pq)) {
    if (pq.length === 0) return <p className="text-muted-foreground">No pre-qualification data captured.</p>;
    return <ul className="list-disc pl-5">{pq.map((x, i) => <li key={i}>{typeof x === "string" ? x : JSON.stringify(x)}</li>)}</ul>;
  }
  if (typeof pq === "object") {
    return (
      <div className="space-y-2">
        {Object.entries(pq).map(([k, v]) => (
          <div key={k} className="grid grid-cols-3 gap-2">
            <div className="text-muted-foreground capitalize">{k.replace(/_/g, " ")}</div>
            <div className="col-span-2 whitespace-pre-wrap">
              {Array.isArray(v) ? <ul className="list-disc pl-5">{v.map((vv: any, i: number) => <li key={i}>{typeof vv === "string" ? vv : JSON.stringify(vv)}</li>)}</ul>
                : typeof v === "object" ? <pre className="text-xs bg-muted p-2 rounded">{JSON.stringify(v, null, 2)}</pre>
                : String(v)}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return <p className="whitespace-pre-wrap">{String(pq)}</p>;
}

function DocsTab({ tenderId, items, reload }: { tenderId: string; items: any[]; reload: () => void }) {
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ title: "", file_url: "", doc_type: "tender_doc" });
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const extract = useServerFn(aiExtractDocText);

  async function add() {
    if (!f.title) return toast.error("Title required");
    const { error } = await supabase.from("tender_documents").insert({ ...f, tender_id: tenderId });
    if (error) return toast.error(error.message);
    setShow(false); setF({ title: "", file_url: "", doc_type: "tender_doc" }); reload();
  }
  async function remove(id: string) {
    if (!confirm("Delete this document?")) return;
    await supabase.from("tender_documents").delete().eq("id", id); reload();
  }
  async function runExtract(id: string) {
    setBusyId(id);
    try { const r = await extract({ data: { document_id: id } }); toast.success(`Extracted ${r.length} chars`); reload(); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusyId(null); }
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Attach document</Button>
      </div>
      {show && (
        <div className="grid sm:grid-cols-3 gap-2">
          <input className="h-9 rounded-md border bg-background px-2 text-sm" placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <input className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-2" placeholder="File URL (PDF/HTML)" value={f.file_url} onChange={(e) => setF({ ...f, file_url: e.target.value })} />
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.doc_type} onChange={(e) => setF({ ...f, doc_type: e.target.value })}>
            {["tender_doc","corrigendum","addendum","drawing","boq","spec","reference"].map((x) => <option key={x} value={x}>{x.replace("_"," ")}</option>)}
          </select>
          <Button size="sm" className="sm:col-span-3" onClick={add}>Save</Button>
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">No documents attached.</p> : (
        <ul className="space-y-2 text-sm">
          {items.map((d) => (
            <li key={d.id} className="border rounded-md p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-medium">{d.title}</span>
                  <span className="text-xs text-muted-foreground">{d.doc_type ?? "—"} · {format(new Date(d.created_at), "dd MMM yyyy")}</span>
                </div>
                <div className="flex items-center gap-2">
                  {d.file_url && <a className="text-primary inline-flex items-center text-xs" href={d.file_url} target="_blank" rel="noreferrer">Open <ExternalLink className="h-3 w-3 ml-0.5" /></a>}
                  {d.file_url && (
                    <Button size="sm" variant="outline" disabled={busyId === d.id} onClick={() => runExtract(d.id)}>
                      {busyId === d.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1" />}
                      {d.ai_extracted_text ? "Re-extract" : "Extract text"}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === d.id ? null : d.id)}>{openId === d.id ? "Hide" : "View"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(d.id)}><Trash2 className="h-3.5 w-3.5 text-rose-600" /></Button>
                </div>
              </div>
              {openId === d.id && (
                <div className="mt-2 max-h-96 overflow-auto rounded bg-muted p-3 text-xs whitespace-pre-wrap">
                  {d.ai_extracted_text ?? <span className="text-muted-foreground">No AI text extracted yet. Click "Extract text".</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
