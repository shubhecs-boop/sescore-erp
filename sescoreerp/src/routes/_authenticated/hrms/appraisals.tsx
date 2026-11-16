import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { Plus, Award, Star, Sparkles, Trash2, Loader2, TrendingUp, Users, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import { suggestAppraisal } from "@/lib/appraisal.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/hrms/appraisals")({ component: AppraisalsPage });

/* KPI data is stored in appraisals.kpi_data as { kpis: Kpi[], manager_comments, self_comments } */
type Kpi = { name: string; weight: number; target: string; achieved: string; score: number | null };
const DEFAULT_KPIS: Kpi[] = [
  { name: "Project delivery on schedule", weight: 30, target: "≥ 90% milestones on time", achieved: "", score: null },
  { name: "Quality (NCRs / rework)", weight: 20, target: "≤ 2 NCRs per quarter", achieved: "", score: null },
  { name: "Safety compliance", weight: 15, target: "Zero LTI, 100% PTW", achieved: "", score: null },
  { name: "Cost control / billing", weight: 20, target: "RA bills on time, within budget", achieved: "", score: null },
  { name: "Teamwork & reporting", weight: 15, target: "DSRs daily, responsive", achieved: "", score: null },
];
const STATUS_FLOW = ["draft", "self_review", "manager_review", "hr_review", "completed"] as const;
const STATUS_LABEL: Record<string, string> = { draft: "Draft", self_review: "Self review", manager_review: "Manager review", hr_review: "HR review", completed: "Completed" };
const STATUS_CLS: Record<string, string> = { draft: "bg-slate-500/10 text-slate-700", self_review: "bg-sky-500/10 text-sky-700", manager_review: "bg-amber-500/10 text-amber-700", hr_review: "bg-violet-500/10 text-violet-700", completed: "bg-emerald-500/10 text-emerald-700" };

function kpiScore(kpis: Kpi[]) {
  const w = kpis.reduce((s, k) => s + Number(k.weight || 0), 0);
  if (!w) return null;
  const scored = kpis.filter((k) => k.score != null);
  if (!scored.length) return null;
  return Math.round(scored.reduce((s, k) => s + (Number(k.weight || 0) * Number(k.score)) / 5, 0) / w * 100);
}
function parseKpi(raw: any): { kpis: Kpi[]; manager_comments: string; self_comments: string } {
  const d = raw && typeof raw === "object" ? raw : {};
  return { kpis: Array.isArray(d.kpis) && d.kpis.length ? d.kpis : DEFAULT_KPIS.map((k) => ({ ...k })), manager_comments: d.manager_comments ?? "", self_comments: d.self_comments ?? "" };
}
const stars = (n: number | null | undefined) => (n == null || !Number(n) ? "—" : `${Number(n).toFixed(1)} ★`);

function AppraisalsPage() {
  const qc = useQueryClient();
  const suggest = useServerFn(suggestAppraisal);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ employee_id: "", cycle_label: defaultCycle(), manager_rating: "", status: "draft" });
  const [sel, setSel] = useState<any>(null);
  const [kpiData, setKpiData] = useState(parseKpi(null));
  const [aiBusy, setAiBusy] = useState(false);
  const [fCycle, setFCycle] = useState("all");
  const [fStatus, setFStatus] = useState("all");
  const [fDept, setFDept] = useState("all");

  const { data = [], isLoading } = useQuery({
    queryKey: ["appraisals"],
    queryFn: async () => (await supabase.from("appraisals").select("*,employees(full_name,employee_code,designation,department,ctc_annual)").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: emps = [] } = useQuery({
    queryKey: ["emp-list-active"],
    queryFn: async () => (await supabase.from("employees").select("id,full_name,employee_code,designation,department").eq("employment_status", "active").order("full_name")).data ?? [],
  });

  const cycles = useMemo(() => Array.from(new Set((data as any[]).map((a) => a.cycle_label))).sort().reverse(), [data]);
  const depts = useMemo(() => Array.from(new Set((data as any[]).map((a) => a.employees?.department).filter(Boolean))).sort(), [data]);
  const rows = useMemo(() => (data as any[]).filter((a) => (fCycle === "all" || a.cycle_label === fCycle) && (fStatus === "all" || a.status === fStatus) && (fDept === "all" || a.employees?.department === fDept)), [data, fCycle, fStatus, fDept]);

  const create = useMutation({
    mutationFn: async (p: any) => {
      if (!p.employee_id || !p.cycle_label) throw new Error("Employee and cycle required");
      const targets = p.employee_id === "__all__" ? (emps as any[]).map((e) => e.id) : [p.employee_id];
      const existing = new Set((data as any[]).filter((a) => a.cycle_label === p.cycle_label).map((a) => a.employee_id));
      const payload = targets.filter((id) => !existing.has(id)).map((employee_id) => ({ employee_id, cycle_label: p.cycle_label, manager_rating: p.manager_rating ? Number(p.manager_rating) : null, status: p.status, kpi_data: { kpis: DEFAULT_KPIS, manager_comments: "", self_comments: "" } }));
      if (!payload.length) throw new Error("Cycle already exists for the selected employee(s)");
      const { error } = await supabase.from("appraisals").insert(payload as any);
      if (error) throw error;
      return payload.length;
    },
    onSuccess: (n) => { toast.success(`${n} appraisal${n > 1 ? "s" : ""} created`); setOpen(false); qc.invalidateQueries({ queryKey: ["appraisals"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const save = useMutation({
    mutationFn: async (patch: any) => {
      const { error } = await supabase.from("appraisals").update(patch).eq("id", sel.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["appraisals"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("appraisals").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Deleted"); setSel(null); qc.invalidateQueries({ queryKey: ["appraisals"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  function openDetail(a: any) { setSel(a); setKpiData(parseKpi(a.kpi_data)); }
  function saveDetail(extra: any = {}) {
    save.mutate({ kpi_data: kpiData, manager_rating: sel.manager_rating ? Number(sel.manager_rating) : null, final_rating: sel.final_rating ? Number(sel.final_rating) : null, final_increment_pct: sel.final_increment_pct ? Number(sel.final_increment_pct) : null, status: sel.status, ...extra });
  }
  async function runAi() {
    if (!sel) return;
    setAiBusy(true);
    try {
      saveDetail();
      const r = await suggest({ data: { appraisal_id: sel.id, employee: { name: sel.employees?.full_name ?? "", designation: sel.employees?.designation ?? null, department: sel.employees?.department ?? null, ctc_annual: sel.employees?.ctc_annual ?? null }, cycle_label: sel.cycle_label, kpis: kpiData.kpis.map((k) => ({ name: k.name, weight: Number(k.weight || 0), target: k.target || null, achieved: k.achieved || null, score: k.score == null ? null : Number(k.score) })), manager_rating: sel.manager_rating ? Number(sel.manager_rating) : null, manager_comments: kpiData.manager_comments || null } });
      setSel({ ...sel, ai_suggested_rating: r.rating, ai_suggested_increment_pct: r.increment_pct, ai_summary: r.summary });
      qc.invalidateQueries({ queryKey: ["appraisals"] });
      toast.success("AI suggestion ready");
    } catch (e: any) { toast.error(e?.message ?? "AI unavailable"); } finally { setAiBusy(false); }
  }

  const dist = ratingDistribution(data as any[]);
  const avgRating = avg((data as any[]).map((a) => Number(a.final_rating ?? a.manager_rating)).filter((n) => !isNaN(n) && n > 0));
  const score = kpiScore(kpiData.kpis);
  const weightSum = kpiData.kpis.reduce((s, k) => s + Number(k.weight || 0), 0);

  return (
    <div>
      <PageHeader
        title="Appraisals"
        subtitle="KPI-based performance cycles: set KPIs → self & manager review → AI-suggested rating → HR finalises increment."
        action={<Button onClick={() => { setForm({ employee_id: "", cycle_label: defaultCycle(), manager_rating: "", status: "draft" }); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New cycle</Button>}
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <Stat label="Total appraisals" value={data.length} icon={Award} />
        <Stat label="Awaiting review" value={(data as any[]).filter((a) => a.status !== "completed" && a.status !== "draft").length} icon={Clock} />
        <Stat label="Completed" value={(data as any[]).filter((a) => a.status === "completed").length} icon={CheckCircle2} />
        <Stat label="Avg rating" value={avgRating ? `${avgRating.toFixed(1)} ★` : "—"} icon={Star} />
        <Stat label="Avg increment" value={(() => { const xs = (data as any[]).map((a) => Number(a.final_increment_pct)).filter((n) => n > 0); return xs.length ? `${avg(xs).toFixed(1)}%` : "—"; })()} icon={TrendingUp} />
      </div>

      <div className="grid lg:grid-cols-3 gap-3 mb-4">
        <Card className="lg:col-span-2"><CardContent className="p-4">
          <div className="flex items-center justify-between mb-3"><h3 className="font-semibold text-sm">Rating distribution</h3><span className="text-xs text-muted-foreground">{(data as any[]).filter((a) => Number(a.final_rating ?? a.manager_rating) > 0).length} rated</span></div>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="text-center">
                <div className="text-xs text-muted-foreground mb-1">{n}★</div>
                <div className="h-16 bg-muted rounded relative overflow-hidden">
                  <div className="absolute bottom-0 left-0 right-0 bg-primary" style={{ height: `${dist.max ? (dist.buckets[n] / dist.max) * 100 : 0}%` }} />
                </div>
                <div className="text-xs font-mono mt-1">{dist.buckets[n]}</div>
              </div>
            ))}
          </div>
        </CardContent></Card>
        <Card><CardContent className="p-4 text-sm space-y-2">
          <h3 className="font-semibold text-sm">How a cycle works</h3>
          <ol className="list-decimal list-inside space-y-1 text-xs text-muted-foreground">
            <li><b className="text-foreground">Draft</b> — HR creates the cycle (all employees at once or one); default construction KPIs are added, editable per person.</li>
            <li><b className="text-foreground">Self review</b> — employee records what was achieved.</li>
            <li><b className="text-foreground">Manager review</b> — manager scores each KPI (1–5) and rates overall.</li>
            <li><b className="text-foreground">AI suggestion</b> — weighted KPI score → suggested rating & increment, with reasons.</li>
            <li><b className="text-foreground">HR review → Completed</b> — final rating and increment % recorded.</li>
          </ol>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <Select value={fCycle} onValueChange={setFCycle}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All cycles</SelectItem>{cycles.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
        <Select value={fStatus} onValueChange={setFStatus}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{STATUS_FLOW.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>
        <Select value={fDept} onValueChange={setFDept}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All departments</SelectItem>{depts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select>
      </div>

      <ResponsiveTable
        rows={rows}
        rowKey={(r) => r.id}
        primaryColumn="emp"
        onRowClick={openDetail}
        empty={isLoading ? "Loading…" : "No appraisals yet. Click New cycle — you can create one for every active employee in one go."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => (
            <div>
              <div className="font-medium">{r.employees?.full_name ?? "—"}</div>
              <div className="text-xs text-muted-foreground">{r.employees?.employee_code ?? ""} · {r.employees?.designation ?? ""}{r.employees?.department ? ` · ${r.employees.department}` : ""}</div>
            </div>
          )},
          { key: "cycle", header: "Cycle", cell: (r) => <Badge variant="outline">{r.cycle_label}</Badge> },
          { key: "kpi", header: "KPI score", cell: (r) => { const s = kpiScore(parseKpi(r.kpi_data).kpis); return s == null ? <span className="text-xs text-muted-foreground">not scored</span> : <div className="min-w-[90px]"><div className="text-xs font-semibold">{s}%</div><Progress value={s} className="h-1 mt-1" /></div>; } },
          { key: "mgr", header: "Manager", cell: (r) => <span className="font-mono text-xs">{stars(r.manager_rating)}</span>, hideOnMobile: true },
          { key: "ai", header: "AI suggests", cell: (r) => r.ai_suggested_rating ? <span className="font-mono text-xs text-primary">{Number(r.ai_suggested_rating).toFixed(1)} ★ · +{Number(r.ai_suggested_increment_pct ?? 0).toFixed(1)}%</span> : <span className="text-xs text-muted-foreground">—</span>, hideOnMobile: true },
          { key: "final", header: "Final", cell: (r) => r.final_rating ? <span className="font-mono text-xs font-bold">{Number(r.final_rating).toFixed(1)} ★{r.final_increment_pct ? <span className="text-emerald-700"> · +{Number(r.final_increment_pct).toFixed(1)}%</span> : null}</span> : <span className="text-xs text-muted-foreground">pending</span> },
          { key: "status", header: "Status", cell: (r) => <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS_CLS[r.status] ?? "")}>{STATUS_LABEL[r.status] ?? r.status}</span> },
        ]}
      />

      {/* ---- New cycle ---- */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New appraisal cycle</DrawerTitle><DrawerDescription>Create for one employee or for everyone active. Default KPIs are added and can be edited per person.</DrawerDescription></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__"><span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> All active employees ({(emps as any[]).length})</span></SelectItem>
                  {(emps as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Cycle label *</Label><Input value={form.cycle_label} onChange={(e) => setForm({ ...form, cycle_label: e.target.value })} placeholder="e.g. H1-2026" /></div>
            <div><Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUS_FLOW.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => create.mutate(form)} disabled={create.isPending}>Create</Button></DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* ---- Detail / review ---- */}
      <Drawer open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DrawerContent size="xl">
          {sel && (
            <>
              <DrawerHeader>
                <DrawerTitle className="flex items-center gap-2 flex-wrap">{sel.employees?.full_name} <Badge variant="outline">{sel.cycle_label}</Badge> <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", STATUS_CLS[sel.status] ?? "")}>{STATUS_LABEL[sel.status] ?? sel.status}</span></DrawerTitle>
                <DrawerDescription>{sel.employees?.employee_code} · {sel.employees?.designation ?? "—"} · {sel.employees?.department ?? "—"}</DrawerDescription>
              </DrawerHeader>
              <DrawerBody className="space-y-5">
                {/* KPIs */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-sm">KPIs <span className="text-xs font-normal text-muted-foreground">(weights total {weightSum}%{weightSum !== 100 ? " — should be 100%" : ""})</span></h3>
                    <div className="flex items-center gap-2">
                      {score != null && <span className="text-xs font-semibold">Weighted score: <span className={score >= 75 ? "text-emerald-700" : score >= 60 ? "text-amber-700" : "text-red-700"}>{score}%</span></span>}
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setKpiData({ ...kpiData, kpis: [...kpiData.kpis, { name: "", weight: 0, target: "", achieved: "", score: null }] })}><Plus className="h-3 w-3 mr-1" /> KPI</Button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="hidden sm:grid grid-cols-[1fr_60px_1fr_1fr_80px_28px] gap-2 text-[10px] uppercase tracking-wider text-muted-foreground px-1"><span>KPI</span><span>Weight</span><span>Target</span><span>Achieved</span><span>Score 1–5</span><span /></div>
                    {kpiData.kpis.map((k, i) => (
                      <div key={i} className="grid sm:grid-cols-[1fr_60px_1fr_1fr_80px_28px] gap-2 items-center rounded-md border p-2">
                        <Input value={k.name} placeholder="KPI" onChange={(e) => setKpiData({ ...kpiData, kpis: kpiData.kpis.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} className="h-8 text-xs" />
                        <Input type="number" value={k.weight} onChange={(e) => setKpiData({ ...kpiData, kpis: kpiData.kpis.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x) })} className="h-8 text-xs" />
                        <Input value={k.target} placeholder="Target" onChange={(e) => setKpiData({ ...kpiData, kpis: kpiData.kpis.map((x, j) => j === i ? { ...x, target: e.target.value } : x) })} className="h-8 text-xs" />
                        <Input value={k.achieved} placeholder="What was achieved" onChange={(e) => setKpiData({ ...kpiData, kpis: kpiData.kpis.map((x, j) => j === i ? { ...x, achieved: e.target.value } : x) })} className="h-8 text-xs" />
                        <Select value={k.score == null ? "" : String(k.score)} onValueChange={(v) => setKpiData({ ...kpiData, kpis: kpiData.kpis.map((x, j) => j === i ? { ...x, score: v === "" ? null : Number(v) } : x) })}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="—" /></SelectTrigger>
                          <SelectContent>{[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{n} ★</SelectItem>)}</SelectContent>
                        </Select>
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setKpiData({ ...kpiData, kpis: kpiData.kpis.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Comments */}
                <section className="grid sm:grid-cols-2 gap-3">
                  <div><Label>Self review (employee)</Label><Textarea rows={3} value={kpiData.self_comments} onChange={(e) => setKpiData({ ...kpiData, self_comments: e.target.value })} placeholder="Key achievements, challenges, support needed…" /></div>
                  <div><Label>Manager comments</Label><Textarea rows={3} value={kpiData.manager_comments} onChange={(e) => setKpiData({ ...kpiData, manager_comments: e.target.value })} placeholder="Strengths, areas to improve, recommendation…" /></div>
                </section>

                {/* Ratings */}
                <section className="grid sm:grid-cols-3 gap-3">
                  <div><Label>Manager rating (1–5)</Label><Input type="number" step="0.1" min="1" max="5" value={sel.manager_rating ?? ""} onChange={(e) => setSel({ ...sel, manager_rating: e.target.value })} /></div>
                  <div className="rounded-md border bg-primary/5 p-3">
                    <div className="flex items-center justify-between"><Label className="flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-primary" /> AI suggestion</Label><Button size="sm" variant="outline" className="h-7 text-xs" onClick={runAi} disabled={aiBusy}>{aiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Suggest"}</Button></div>
                    <div className="mt-1 text-lg font-bold">{sel.ai_suggested_rating ? `${Number(sel.ai_suggested_rating).toFixed(1)} ★` : "—"} <span className="text-sm font-medium text-emerald-700">{sel.ai_suggested_increment_pct ? `+${Number(sel.ai_suggested_increment_pct).toFixed(1)}%` : ""}</span></div>
                    {sel.ai_suggested_rating && <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => setSel({ ...sel, final_rating: sel.ai_suggested_rating, final_increment_pct: sel.ai_suggested_increment_pct })}>Use as final</Button>}
                  </div>
                  <div className="space-y-2">
                    <div><Label>Final rating</Label><Input type="number" step="0.1" min="1" max="5" value={sel.final_rating ?? ""} onChange={(e) => setSel({ ...sel, final_rating: e.target.value })} /></div>
                    <div><Label>Final increment %</Label><Input type="number" step="0.1" min="0" max="50" value={sel.final_increment_pct ?? ""} onChange={(e) => setSel({ ...sel, final_increment_pct: e.target.value })} /></div>
                  </div>
                </section>
                {sel.ai_summary && <div className="rounded-md border p-3 text-xs whitespace-pre-wrap text-muted-foreground"><span className="font-medium text-foreground">AI reasoning: </span>{sel.ai_summary}</div>}
                {sel.employees?.ctc_annual && sel.final_increment_pct ? <div className="text-xs text-muted-foreground">New CTC if applied: <b className="text-foreground">₹{Math.round(Number(sel.employees.ctc_annual) * (1 + Number(sel.final_increment_pct) / 100)).toLocaleString("en-IN")}</b> / yr (from ₹{Number(sel.employees.ctc_annual).toLocaleString("en-IN")})</div> : null}

                {/* Status */}
                <section>
                  <Label>Stage</Label>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {STATUS_FLOW.map((s, i) => (
                      <button key={s} type="button" onClick={() => setSel({ ...sel, status: s })} className={cn("rounded-full border px-2.5 py-1 text-xs", sel.status === s ? "border-primary bg-primary text-primary-foreground" : STATUS_FLOW.indexOf(sel.status) > i ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700" : "bg-background hover:border-primary/50")}>{i + 1}. {STATUS_LABEL[s]}</button>
                    ))}
                  </div>
                </section>
              </DrawerBody>
              <DrawerFooter className="justify-between">
                <Button variant="ghost" className="text-destructive" onClick={() => { if (confirm("Delete this appraisal?")) remove.mutate(sel.id); }}><Trash2 className="h-4 w-4 mr-1" /> Delete</Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setSel(null)}>Close</Button>
                  <Button onClick={() => saveDetail()} disabled={save.isPending}>{save.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null} Save</Button>
                </div>
              </DrawerFooter>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: any) {
  return (
    <Card><CardContent className="p-3 flex items-center justify-between">
      <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-bold mt-0.5">{value}</div></div>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardContent></Card>
  );
}
function defaultCycle() { const d = new Date(); return `${d.getMonth() < 6 ? "H1" : "H2"}-${d.getFullYear()}`; }
function avg(ns: number[]) { return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0; }
function ratingDistribution(rows: any[]) {
  const buckets: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of rows) { const v = Number(r.final_rating ?? r.manager_rating); if (!v) continue; buckets[Math.max(1, Math.min(5, Math.round(v)))]++; }
  return { buckets, max: Math.max(...Object.values(buckets), 1) };
}
