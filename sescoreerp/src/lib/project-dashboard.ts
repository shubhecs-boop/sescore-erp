// Project dashboard data layer: one bundle fetch, derived metrics, and the
// role → section visibility map used by /projects and /projects/$projectId.
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/hooks/use-auth";
import { differenceInCalendarDays, addMonths, endOfMonth, format, startOfMonth } from "date-fns";

/* ------------------------------------------------------------------ */
/* Role → view                                                         */
/* ------------------------------------------------------------------ */

/** Which "lens" a user sees the project through. Picks the strongest role. */
export type ProjectView = "exec" | "pm" | "finance" | "site" | "viewer";

export function resolveProjectView(roles: AppRole[]): ProjectView {
  if (roles.some((r) => r === "super_admin" || r === "admin" || r === "director")) return "exec";
  if (roles.includes("project_manager")) return "pm";
  if (roles.includes("accounts")) return "finance";
  if (roles.includes("site_engineer")) return "site";
  return "viewer";
}

export const VIEW_LABEL: Record<ProjectView, string> = {
  exec: "Executive view",
  pm: "Project manager view",
  finance: "Finance view",
  site: "Site view",
  viewer: "Read-only view",
};

export type Section =
  | "financeKpis" | "siteKpis" | "progress" | "budgetChart" | "trend" | "details"
  | "actions" | "milestones" | "workItems" | "risks" | "timeline" | "activity"
  | "collections" | "subcontract" | "procurement" | "hseq" | "ai" | "registers";

const SECTION_VIEWS: Record<Section, ProjectView[]> = {
  financeKpis: ["exec", "pm", "finance"],
  siteKpis: ["exec", "pm", "site"],
  progress: ["exec", "pm", "finance", "site", "viewer"],
  budgetChart: ["exec", "pm", "finance"],
  trend: ["exec", "pm", "finance", "site", "viewer"],
  details: ["exec", "pm", "finance", "site", "viewer"],
  actions: ["exec", "pm", "finance", "site"],
  milestones: ["exec", "pm", "finance", "site", "viewer"],
  workItems: ["exec", "pm", "site"],
  risks: ["exec", "pm", "finance", "site"],
  timeline: ["exec", "pm", "site", "viewer"],
  activity: ["exec", "pm", "finance", "site"],
  collections: ["exec", "pm", "finance"],
  subcontract: ["exec", "pm", "finance"],
  procurement: ["exec", "pm", "finance"],
  hseq: ["exec", "pm", "site"],
  ai: ["exec", "pm", "finance", "site"],
  registers: ["exec", "pm", "site"],
};

export function canSee(view: ProjectView, section: Section): boolean {
  return SECTION_VIEWS[section].includes(view);
}

/** Categories of actions / risks / activity, used to filter per view. */
export type Category = "schedule" | "cost" | "finance" | "quality" | "safety" | "site" | "procurement" | "subcontract";

const VIEW_CATEGORIES: Record<ProjectView, Category[]> = {
  exec: ["schedule", "cost", "finance", "quality", "safety", "site", "procurement", "subcontract"],
  pm: ["schedule", "cost", "finance", "quality", "safety", "site", "procurement", "subcontract"],
  finance: ["schedule", "cost", "finance", "procurement", "subcontract"],
  site: ["schedule", "quality", "safety", "site"],
  viewer: ["schedule"],
};

export function categoriesFor(view: ProjectView): Category[] {
  return VIEW_CATEGORIES[view];
}

/* ------------------------------------------------------------------ */
/* Fetch                                                               */
/* ------------------------------------------------------------------ */

export interface ProjectBundle {
  project: any;
  pm: { id: string; full_name: string | null; designation: string | null; avatar_url: string | null } | null;
  milestones: any[];
  raBills: any[];
  gstInvoices: any[];
  budgets: any[];
  pos: any[];
  vendorInvoices: any[];
  scBills: any[];
  backCharges: any[];
  fuel: any[];
  expenses: any[];
  advances: any[];
  dsr: any[];
  dpr: any[];
  snags: any[];
  rfis: any[];
  ncrs: any[];
  inspections: any[];
  incidents: any[];
  permits: any[];
  toolbox: any[];
  workOrders: any[];
  storesIndents: any[];
  purchaseIndents: any[];
  alerts: any[];
  evm: any | null;
  drawings: number;
  handover: any[];
  sites: any[];
  designFlow: any | null;
}

const rows = async (p: PromiseLike<{ data: unknown }>): Promise<any[]> => {
  try { return ((await p).data as any[]) ?? []; } catch { return []; }
};

export async function fetchProjectBundle(projectId: string): Promise<ProjectBundle | null> {
  const { data: project } = await supabase
    .from("projects")
    .select("*,clients(name,contact_person,phone,email)")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return null;

  const [
    pmRow, milestones, raBills, gstInvoices, budgets, pos, vendorInvoices, scBills, backCharges,
    fuel, expenses, advances, dsr, dpr, snags, rfis, ncrs, inspections, incidents, permits, toolbox,
    workOrders, storesIndents, purchaseIndents, alerts, evmRows, drawingsRes, handover, sites, designFlowRows,
  ] = await Promise.all([
    (project as any).project_manager_id
      ? supabase.from("profiles").select("id,full_name,designation,avatar_url").eq("id", (project as any).project_manager_id).maybeSingle()
      : Promise.resolve({ data: null } as any),
    rows(supabase.from("project_milestones").select("*").eq("project_id", projectId).order("sort_order").order("target_date")),
    rows(supabase.from("ra_bills").select("id,bill_no,bill_date,status,amount,gross_value,net_payable,retention_amount,mobilization_recovery,created_at").eq("project_id", projectId).order("bill_date", { ascending: false })),
    rows(supabase.from("gst_invoices").select("id,invoice_no,invoice_date,due_date,total,paid_amount,status,doc_type").eq("project_id", projectId)),
    rows(supabase.from("project_budgets").select("id,category,line_item,budget_amount").eq("project_id", projectId)),
    rows(supabase.from("purchase_orders").select("id,po_no,status,grand_total,total_amount,po_date,created_at,delivery_date").eq("project_id", projectId).order("created_at", { ascending: false })),
    rows((supabase as any).from("vendor_invoices").select("id,invoice_no,invoice_date,total_amount,status,po_id,created_at,purchase_orders!inner(project_id)").eq("purchase_orders.project_id", projectId)),
    rows(supabase.from("sc_ra_bills").select("id,bill_no,bill_date,status,net_payable,gross_certified,this_certified,retention_amount,amount_paid,created_at").eq("project_id", projectId).order("bill_date", { ascending: false })),
    rows(supabase.from("sc_back_charges").select("id,amount,status,charge_date").eq("project_id", projectId)),
    rows(supabase.from("equipment_fuel_logs").select("amount,log_date").eq("project_id", projectId)),
    rows(supabase.from("expense_claims").select("amount,status,claim_date").eq("project_id", projectId)),
    rows(supabase.from("party_advances").select("amount,adjusted_amount,party_type,status").eq("project_id", projectId)),
    rows(supabase.from("daily_site_reports").select("id,report_date,status,manpower,work_done,issues,weather,created_at").eq("project_id", projectId).order("report_date", { ascending: false }).limit(60)),
    rows(supabase.from("dpr_entries").select("report_date,progress_pct,manpower").eq("project_id", projectId).order("report_date", { ascending: true })),
    rows(supabase.from("snags").select("id,title,status,severity,created_at,updated_at,closed_at").eq("project_id", projectId).order("created_at", { ascending: false })),
    rows(supabase.from("rfis").select("id,rfi_no,subject,status,priority,created_at,responded_at").eq("project_id", projectId).order("created_at", { ascending: false })),
    rows(supabase.from("qa_ncrs").select("id,ncr_no,status,severity,target_close_date,raised_at,closed_at,description").eq("project_id", projectId).order("raised_at", { ascending: false })),
    rows(supabase.from("qa_inspections").select("id,status,score,performed_at,location").eq("project_id", projectId).order("performed_at", { ascending: false })),
    rows(supabase.from("hse_incidents").select("id,incident_no,severity,status,occurred_at,description,incident_type").eq("project_id", projectId).order("occurred_at", { ascending: false })),
    rows(supabase.from("hse_permits").select("id,permit_no,status,valid_from,valid_to,permit_type").eq("project_id", projectId).order("valid_to", { ascending: false })),
    rows(supabase.from("hse_toolbox_talks").select("id,talk_date,topic").eq("project_id", projectId).order("talk_date", { ascending: false }).limit(10)),
    rows(supabase.from("work_orders").select("id,wo_no,status,value,contractor,start_date,end_date,created_at").eq("project_id", projectId).order("created_at", { ascending: false })),
    rows(supabase.from("stores_indents").select("id,indent_no,status,created_at,required_by").eq("project_id", projectId)),
    rows(supabase.from("purchase_indents").select("id,indent_no,status,created_at").eq("project_id", projectId)),
    rows(supabase.from("analytics_alerts").select("id,kind,message,metric,severity,status,created_at").eq("project_id", projectId).eq("status", "open")),
    rows(supabase.from("project_evm_snapshots").select("*").eq("project_id", projectId).order("snapshot_date", { ascending: false }).limit(1)),
    supabase.from("drawing_register").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    rows(supabase.from("project_handover").select("id,item,status,due_date,completed_on").eq("project_id", projectId)),
    rows(supabase.from("sites").select("id,name,lat,lng,address").eq("project_id", projectId)),
    rows((supabase as any).from("design_flows").select("id,current_stage,overall_status,updated_at").eq("project_id", projectId).limit(1)),
  ]);

  return {
    project,
    pm: (pmRow as any)?.data ?? null,
    milestones, raBills, gstInvoices, budgets, pos, vendorInvoices, scBills, backCharges,
    fuel, expenses, advances, dsr, dpr, snags, rfis, ncrs, inspections, incidents, permits, toolbox,
    workOrders, storesIndents, purchaseIndents, alerts,
    evm: evmRows[0] ?? null,
    drawings: (drawingsRes as any)?.count ?? 0,
    handover, sites,
    designFlow: designFlowRows[0] ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Derived metrics                                                     */
/* ------------------------------------------------------------------ */

export type Severity = "high" | "medium" | "info";

export interface ActionItem {
  id: string;
  title: string;
  detail: string;
  severity: Severity;
  category: Category;
  date: string | null;
  /** Tab suffix under /projects/$id (e.g. "/dsr") or absolute route. */
  to: string;
}

export interface RiskItem {
  id: string;
  title: string;
  detail: string;
  category: Category;
  probability: number; // 1-5
  impact: number;      // 1-5
  score: number;
  level: "critical" | "high" | "medium" | "low";
}

export interface ActivityItem {
  id: string;
  ts: string;
  text: string;
  category: Category;
  kind: string;
}

export interface TrendPoint { label: string; planned: number; actual: number | null }

export interface ProjectMetrics {
  contractValue: number;
  approvedBudget: number | null;
  actualExpense: number;
  materialCost: number;
  subcontractCost: number;
  equipmentCost: number;
  otherCost: number;
  committedCost: number;
  remainingBudget: number;
  budgetUsedPct: number;
  grossBilled: number;
  netBilled: number;
  retentionHeld: number;
  mobilizationRecovered: number;
  mobilizationReceived: number;
  billingPct: number;
  invoicedTotal: number;
  collected: number;
  outstanding: number;
  overdueReceivables: number;
  collectionPct: number;
  physicalPct: number;
  timePct: number;
  physVsTime: number;
  daysRemaining: number | null;
  elapsedDays: number;
  totalDays: number | null;
  isOverdue: boolean;
  health: "not_started" | "on_track" | "at_risk" | "delayed" | "completed";
  milestones: { total: number; completed: number; inProgress: number; notStarted: number; delayed: number; next: any | null };
  progressSplit: { completed: number; inProgress: number; notStarted: number };
  trend: TrendPoint[];
  budgetChart: { head: string; budget: number; actual: number }[];
  workItems: { open: number; inProgress: number; review: number; closed: number; total: number };
  manpowerToday: number;
  manpowerAvg7: number;
  manpowerSeries: { date: string; manpower: number }[];
  dsrPendingApproval: number;
  dsrMissingToday: boolean;
  openSnags: number;
  openRfis: number;
  openNcrs: number;
  openIncidents: number;
  activePermits: number;
  expiringPermits: number;
  inspectionPassPct: number | null;
  wo: { total: number; active: number; value: number; scCertified: number; scPaid: number; scRetention: number; backCharges: number; pendingCertification: number };
  procurement: { pos: number; openPos: number; poValue: number; indentsPending: number; invoicesUnpaid: number; invoicesUnpaidValue: number };
  evm: { spi: number | null; cpi: number | null; eac: number | null } | null;
  actions: ActionItem[];
  risks: RiskItem[];
  activity: ActivityItem[];
  siteTimeline: ActivityItem[];
}

const num = (v: unknown) => Number(v || 0);
const sum = (arr: any[], f: (r: any) => unknown) => arr.reduce((s, r) => s + num(f(r)), 0);
const pct = (n: number, d: number) => (d > 0 ? Math.max(0, (n / d) * 100) : 0);
const today = () => new Date();
const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** DSR manpower is stored as a trade→count JSON object (or a number on legacy rows). */
export function manpowerCount(mp: unknown): number {
  if (mp && typeof mp === "object") return Object.values(mp as Record<string, unknown>).reduce<number>((s, v) => s + (Number(v) || 0), 0);
  return Number(mp ?? 0) || 0;
}

export function computeProjectMetrics(b: ProjectBundle): ProjectMetrics {
  const p = b.project;
  const now = today();
  const todayIso = iso(now);

  /* ---- schedule ---- */
  const start = p.start_date ? new Date(p.start_date) : null;
  const end = p.end_date ? new Date(p.end_date) : null;
  const totalDays = start && end ? Math.max(1, differenceInCalendarDays(end, start)) : null;
  const elapsedDays = start ? Math.max(0, differenceInCalendarDays(now, start)) : 0;
  const daysRemaining = end ? differenceInCalendarDays(end, now) : null;
  const timePct = totalDays ? Math.min(100, Math.round((elapsedDays / totalDays) * 100)) : 0;

  /* ---- milestones & physical progress ---- */
  const ms = b.milestones;
  const totalW = sum(ms, (m) => m.weightage_pct) || (ms.length ? ms.length : 0);
  const wOf = (m: any) => (sum(ms, (x) => x.weightage_pct) > 0 ? num(m.weightage_pct) : 1);
  const weightedCompletion = totalW > 0 ? ms.reduce((s, m) => s + (wOf(m) * Math.min(100, num(m.completion_pct))) / 100, 0) / totalW * 100 : 0;
  const physicalPct = Math.round(num(p.progress_pct) > 0 ? num(p.progress_pct) : weightedCompletion);
  const msCompleted = ms.filter((m) => num(m.completion_pct) >= 100 || m.status === "completed");
  const msInProg = ms.filter((m) => num(m.completion_pct) > 0 && num(m.completion_pct) < 100 && m.status !== "completed");
  const msNotStarted = ms.filter((m) => num(m.completion_pct) <= 0 && m.status !== "completed");
  const msDelayed = ms.filter((m) => m.target_date && m.target_date < todayIso && num(m.completion_pct) < 100);
  const nextMs = ms.filter((m) => num(m.completion_pct) < 100).sort((a, c) => String(a.target_date ?? "9") > String(c.target_date ?? "9") ? 1 : -1)[0] ?? null;

  const progressSplit = totalW > 0
    ? {
        completed: Math.round(sum(msCompleted, wOf) / totalW * 100),
        inProgress: Math.round(sum(msInProg, wOf) / totalW * 100),
        notStarted: 0,
      }
    : { completed: physicalPct, inProgress: 0, notStarted: 0 };
  progressSplit.notStarted = Math.max(0, 100 - progressSplit.completed - progressSplit.inProgress);

  /* ---- cost ---- */
  const approvedBudget = b.budgets.length ? sum(b.budgets, (x) => x.budget_amount) : null;
  const liveVendorInv = b.vendorInvoices.filter((v) => !["cancelled", "rejected"].includes(String(v.status)));
  const materialCost = sum(liveVendorInv, (v) => v.total_amount);
  const subcontractCost = sum(b.scBills.filter((s) => s.status !== "draft"), (s) => s.net_payable);
  const equipmentCost = sum(b.fuel, (f) => f.amount);
  const otherCost = sum(b.expenses.filter((e) => ["approved", "paid"].includes(String(e.status))), (e) => e.amount);
  const actualExpense = materialCost + subcontractCost + equipmentCost + otherCost;
  const livePos = b.pos.filter((po) => !["cancelled", "closed", "rejected", "draft"].includes(String(po.status)));
  const poValue = sum(livePos, (po) => po.grand_total ?? po.total_amount);
  const livePoIds = new Set(livePos.map((po) => po.id));
  const invoicedAgainstPos = sum(liveVendorInv.filter((v) => livePoIds.has(v.po_id)), (v) => v.total_amount);
  const committedCost = Math.max(0, poValue - invoicedAgainstPos);
  const budgetBase = approvedBudget ?? num(p.contract_value);
  const remainingBudget = budgetBase - actualExpense - committedCost;
  const budgetUsedPct = pct(actualExpense + committedCost, budgetBase);

  /* ---- billing & collections ---- */
  const grossBilled = sum(b.raBills, (r) => r.gross_value || r.amount);
  const netBilled = sum(b.raBills, (r) => r.net_payable);
  const retentionHeld = sum(b.raBills, (r) => r.retention_amount);
  const mobilizationRecovered = sum(b.raBills, (r) => r.mobilization_recovery);
  const mobilizationReceived = sum(b.advances.filter((a) => a.party_type === "client"), (a) => a.amount);
  const taxInvoices = b.gstInvoices.filter((i) => !i.doc_type || i.doc_type === "tax");
  const invoicedTotal = sum(taxInvoices, (i) => i.total);
  const collected = sum(taxInvoices, (i) => i.paid_amount);
  const outstanding = Math.max(0, invoicedTotal - collected);
  const overdueReceivables = sum(
    taxInvoices.filter((i) => i.due_date && i.due_date < todayIso && num(i.paid_amount) < num(i.total)),
    (i) => num(i.total) - num(i.paid_amount),
  );
  const contractValue = num(p.contract_value);
  const billingPct = pct(grossBilled, contractValue);
  const collectionPct = pct(collected, invoicedTotal);

  /* ---- site ---- */
  const dsrByDate = [...b.dsr].sort((a, c) => (a.report_date > c.report_date ? -1 : 1));
  const latestDsr = dsrByDate[0];
  const manpowerToday = latestDsr && latestDsr.report_date === todayIso ? manpowerCount(latestDsr.manpower) : (latestDsr ? manpowerCount(latestDsr.manpower) : 0);
  const last7 = dsrByDate.slice(0, 7);
  const manpowerAvg7 = last7.length ? Math.round(sum(last7, (d) => manpowerCount(d.manpower)) / last7.length) : 0;
  const manpowerSeries = last7.slice().reverse().map((d) => ({ date: d.report_date, manpower: manpowerCount(d.manpower) }));
  const dsrPendingApproval = b.dsr.filter((d) => d.status === "submitted").length;
  const dsrMissingToday = p.status === "active" && !b.dsr.some((d) => d.report_date === todayIso);
  const openSnags = b.snags.filter((s) => s.status !== "closed").length;
  const openRfis = b.rfis.filter((r) => !["closed", "answered"].includes(String(r.status ?? "open"))).length;
  const openNcrs = b.ncrs.filter((n) => !["closed", "rejected"].includes(String(n.status))).length;
  const openIncidents = b.incidents.filter((i) => i.status !== "closed").length;
  const activePermits = b.permits.filter((x) => x.status === "active" && x.valid_to >= todayIso).length;
  const in7 = iso(new Date(now.getTime() + 7 * 86400000));
  const expiringPermits = b.permits.filter((x) => x.status === "active" && x.valid_to >= todayIso && x.valid_to <= in7).length;
  const scoredInsp = b.inspections.filter((i) => i.status === "pass" || i.status === "fail");
  const inspectionPassPct = scoredInsp.length ? Math.round(scoredInsp.filter((i) => i.status === "pass").length / scoredInsp.length * 100) : null;

  /* ---- work items (snags + RFIs + NCRs + handover) ---- */
  const wi = { open: 0, inProgress: 0, review: 0, closed: 0, total: 0 };
  const bump = (k: keyof typeof wi) => { wi[k]++; wi.total++; };
  for (const s of b.snags) bump(s.status === "closed" ? "closed" : s.status === "in_progress" ? "inProgress" : s.status === "resolved" ? "review" : "open");
  for (const r of b.rfis) bump(["closed", "answered"].includes(String(r.status)) ? "closed" : r.response ? "review" : "open");
  for (const n of b.ncrs) bump(["closed", "rejected"].includes(String(n.status)) ? "closed" : ["accepted", "rework"].includes(String(n.status)) ? "inProgress" : "open");
  for (const h of b.handover) bump(h.status === "completed" ? "closed" : h.status === "in_progress" ? "inProgress" : "open");

  /* ---- subcontract & procurement ---- */
  const activeWos = b.workOrders.filter((w) => !["completed", "closed", "draft"].includes(String(w.status)));
  const wo = {
    total: b.workOrders.length,
    active: activeWos.length,
    value: sum(b.workOrders.filter((w) => w.status !== "draft"), (w) => w.value),
    scCertified: sum(b.scBills, (s) => s.gross_certified),
    scPaid: sum(b.scBills, (s) => s.amount_paid),
    scRetention: sum(b.scBills, (s) => s.retention_amount),
    backCharges: sum(b.backCharges.filter((c) => c.status !== "cancelled"), (c) => c.amount),
    pendingCertification: b.scBills.filter((s) => ["draft", "submitted"].includes(String(s.status))).length,
  };
  const unpaidVendorInv = liveVendorInv.filter((v) => v.status !== "paid");
  const procurement = {
    pos: b.pos.length,
    openPos: livePos.length,
    poValue,
    indentsPending: b.storesIndents.filter((i) => ["open", "pending", "submitted"].includes(String(i.status))).length
      + b.purchaseIndents.filter((i) => ["pending", "submitted", "draft"].includes(String(i.status))).length,
    invoicesUnpaid: unpaidVendorInv.length,
    invoicesUnpaidValue: sum(unpaidVendorInv, (v) => v.total_amount),
  };

  /* ---- health ---- */
  const physVsTime = physicalPct - timePct;
  const isOverdue = !!end && daysRemaining !== null && daysRemaining < 0 && p.status !== "completed" && p.status !== "closed";
  const overBudget = budgetBase > 0 && actualExpense + committedCost > budgetBase;
  const health: ProjectMetrics["health"] =
    p.status === "completed" || p.status === "closed" ? "completed"
    : p.status === "planning" || (physicalPct === 0 && (!start || start > now)) ? "not_started"
    : isOverdue || physVsTime < -15 || overBudget ? "delayed"
    : physVsTime < -5 || msDelayed.length > 0 || overdueReceivables > contractValue * 0.05 ? "at_risk"
    : "on_track";

  /* ---- trend: planned (milestone weightage by target month, else linear) vs actual (DPR) ---- */
  const trend: TrendPoint[] = [];
  if (start) {
    const lastMonth = end && end > now ? end : now;
    const horizon = end ? (end > now ? end : (ms.length ? end : now)) : lastMonth;
    let cur = startOfMonth(start);
    const stop = endOfMonth(horizon);
    let guard = 0;
    while (cur <= stop && guard++ < 36) {
      const mEnd = endOfMonth(cur);
      const mEndIso = iso(mEnd);
      let planned: number;
      if (totalW > 0 && ms.some((m) => m.target_date)) {
        planned = Math.min(100, Math.round(sum(ms.filter((m) => m.target_date && m.target_date <= mEndIso), wOf) / totalW * 100));
      } else if (totalDays) {
        planned = Math.min(100, Math.max(0, Math.round((differenceInCalendarDays(mEnd, start) / totalDays) * 100)));
      } else planned = 0;
      let actual: number | null = null;
      if (mEnd <= now || iso(startOfMonth(cur)) === iso(startOfMonth(now))) {
        const dprUpTo = b.dpr.filter((d) => d.report_date <= mEndIso);
        if (dprUpTo.length) actual = Math.round(Math.max(...dprUpTo.map((d) => num(d.progress_pct))));
        else if (ms.length) {
          const done = ms.filter((m) => m.target_date && m.target_date <= mEndIso && num(m.completion_pct) >= 100);
          actual = Math.round(sum(done, wOf) / (totalW || 1) * 100);
        }
        if (iso(startOfMonth(cur)) === iso(startOfMonth(now))) actual = physicalPct;
      }
      trend.push({ label: format(cur, "MMM yy"), planned, actual });
      cur = addMonths(cur, 1);
    }
  }

  /* ---- budget vs actual by cost head ---- */
  const headOf = (cat: string): string => {
    const c = (cat || "").toLowerCase();
    if (/material|supply|purchase/.test(c)) return "Material";
    if (/sub|labou?r|contract/.test(c)) return "Subcontract";
    if (/equip|plant|machin|fuel|hire/.test(c)) return "Equipment";
    return "Other";
  };
  const budgetByHead: Record<string, number> = { Material: 0, Subcontract: 0, Equipment: 0, Other: 0 };
  for (const bg of b.budgets) budgetByHead[headOf(bg.category)] += num(bg.budget_amount);
  const budgetChart = [
    { head: "Material", budget: budgetByHead.Material, actual: materialCost },
    { head: "Subcontract", budget: budgetByHead.Subcontract, actual: subcontractCost },
    { head: "Equipment", budget: budgetByHead.Equipment, actual: equipmentCost },
    { head: "Other", budget: budgetByHead.Other, actual: otherCost },
  ];

  /* ---- management actions ---- */
  const actions: ActionItem[] = [];
  if (dsrMissingToday && start && start <= now) actions.push({ id: "dsr-missing", title: "Daily site report missing", detail: `No DSR filed for ${format(now, "dd MMM")}.`, severity: "info", category: "site", date: todayIso, to: "/dsr" });
  if (dsrPendingApproval) actions.push({ id: "dsr-approve", title: `${dsrPendingApproval} site report${dsrPendingApproval > 1 ? "s" : ""} awaiting approval`, detail: "Submitted DSRs need PM sign-off.", severity: "medium", category: "site", date: latestDsr?.report_date ?? null, to: "/dsr" });
  for (const m of msDelayed.slice(0, 3)) actions.push({ id: `ms-${m.id}`, title: `Milestone delayed: ${m.name}`, detail: `Target ${format(new Date(m.target_date), "dd MMM yyyy")} · ${num(m.completion_pct)}% complete`, severity: "high", category: "schedule", date: m.target_date, to: "/milestones" });
  const draftRa = b.raBills.filter((r) => ["draft", "submitted"].includes(String(r.status)));
  if (draftRa.length) actions.push({ id: "ra-pending", title: `${draftRa.length} RA bill${draftRa.length > 1 ? "s" : ""} pending certification`, detail: draftRa.map((r) => r.bill_no).slice(0, 3).join(", "), severity: "medium", category: "finance", date: draftRa[0]?.bill_date ?? null, to: "/ra-bills" });
  if (wo.pendingCertification) actions.push({ id: "sc-pending", title: `${wo.pendingCertification} subcontractor bill${wo.pendingCertification > 1 ? "s" : ""} to certify`, detail: "SC RA bills in draft/submitted.", severity: "medium", category: "subcontract", date: null, to: "/sc-bills" });
  if (overdueReceivables > 0) actions.push({ id: "ar-overdue", title: "Overdue receivables", detail: `${fmtCr(overdueReceivables)} past due date — follow up with client.`, severity: "high", category: "finance", date: null, to: "/finance/aging" });
  if (procurement.indentsPending) actions.push({ id: "indents", title: `${procurement.indentsPending} indent${procurement.indentsPending > 1 ? "s" : ""} pending`, detail: "Material indents awaiting approval / RFQ.", severity: "medium", category: "procurement", date: null, to: "/procurement/indents" });
  const staleRfis = b.rfis.filter((r) => !["closed", "answered"].includes(String(r.status ?? "open")) && differenceInCalendarDays(now, new Date(r.created_at)) > 7);
  if (staleRfis.length) actions.push({ id: "rfi-stale", title: `${staleRfis.length} RFI${staleRfis.length > 1 ? "s" : ""} open > 7 days`, detail: staleRfis.map((r) => r.subject).slice(0, 2).join(" · "), severity: "medium", category: "site", date: staleRfis[0].created_at, to: "/field/rfis" });
  const lateNcrs = b.ncrs.filter((n) => !["closed", "rejected"].includes(String(n.status)) && n.target_close_date && n.target_close_date < todayIso);
  if (lateNcrs.length) actions.push({ id: "ncr-late", title: `${lateNcrs.length} NCR${lateNcrs.length > 1 ? "s" : ""} past target close date`, detail: lateNcrs.map((n) => n.ncr_no ?? "NCR").slice(0, 3).join(", "), severity: "high", category: "quality", date: lateNcrs[0].target_close_date, to: "/quality/ncrs" });
  if (openIncidents) actions.push({ id: "hse-open", title: `${openIncidents} HSE incident${openIncidents > 1 ? "s" : ""} open`, detail: "Investigation / closure pending.", severity: "high", category: "safety", date: b.incidents.find((i) => i.status !== "closed")?.occurred_at ?? null, to: "/hse/incidents" });
  if (expiringPermits) actions.push({ id: "ptw-expiring", title: `${expiringPermits} permit${expiringPermits > 1 ? "s" : ""} expiring within 7 days`, detail: "Renew or close permits to work.", severity: "medium", category: "safety", date: null, to: "/hse/permits" });
  const critSnags = b.snags.filter((s) => s.status !== "closed" && s.severity === "high");
  if (critSnags.length) actions.push({ id: "snag-high", title: `${critSnags.length} high-severity snag${critSnags.length > 1 ? "s" : ""} open`, detail: critSnags.map((s) => s.title).slice(0, 2).join(" · "), severity: "medium", category: "site", date: critSnags[0].created_at, to: "/snags" });
  if (overBudget) actions.push({ id: "budget-over", title: "Cost exceeds budget", detail: `Actual + committed ${fmtCr(actualExpense + committedCost)} vs budget ${fmtCr(budgetBase)}.`, severity: "high", category: "cost", date: null, to: "/evm" });
  for (const a of b.alerts.slice(0, 3)) actions.push({ id: `alert-${a.id}`, title: a.message || `${a.kind}: ${a.metric}`, detail: `Analytics anomaly · ${a.metric}`, severity: a.severity === "high" || a.severity === "critical" ? "high" : "medium", category: "cost", date: a.created_at, to: "/analytics/anomalies" });
  if (approvedBudget === null) actions.push({ id: "budget-missing", title: "No approved budget set", detail: "Add budget lines so EVM and cost control can run.", severity: "info", category: "cost", date: null, to: "/evm" });
  if (ms.length === 0) actions.push({ id: "ms-missing", title: "No milestones defined", detail: "Add weighted milestones to track planned vs actual progress.", severity: "info", category: "schedule", date: null, to: "/milestones" });
  if (b.designFlow && b.designFlow.overall_status !== "completed") {
    const st = String(b.designFlow.current_stage ?? "A");
    const isObs = st === "H" || st === "P";
    actions.push({
      id: "design-flow",
      title: isObs ? `Fire NOC observations at Stage ${st}` : `Design & Fire NOC at Stage ${st}`,
      detail: `Status: ${String(b.designFlow.overall_status ?? "in_progress").replace(/_/g, " ")}`,
      severity: isObs ? "high" : "info",
      category: "quality",
      date: b.designFlow.updated_at ?? null,
      to: "/design-flow",
    });
  }
  const sevRank: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
  actions.sort((a, c) => sevRank[a.severity] - sevRank[c.severity]);

  /* ---- risk register (auto-detected from live data) ---- */
  const risks: RiskItem[] = [];
  const addRisk = (r: Omit<RiskItem, "score" | "level">) => {
    const score = r.probability * r.impact;
    risks.push({ ...r, score, level: score >= 16 ? "critical" : score >= 10 ? "high" : score >= 5 ? "medium" : "low" });
  };
  if (physVsTime < -5 && p.status === "active") addRisk({ id: "r-slip", title: "Schedule slippage", detail: `Physical ${physicalPct}% vs time elapsed ${timePct}%`, category: "schedule", probability: physVsTime < -15 ? 5 : 4, impact: physVsTime < -15 ? 4 : 3 });
  if (isOverdue) addRisk({ id: "r-overdue", title: "Past planned completion", detail: `${Math.abs(daysRemaining ?? 0)} days beyond end date`, category: "schedule", probability: 5, impact: 4 });
  if (msDelayed.length) addRisk({ id: "r-ms", title: "Delayed milestones", detail: `${msDelayed.length} milestone${msDelayed.length > 1 ? "s" : ""} past target`, category: "schedule", probability: Math.min(5, 2 + msDelayed.length), impact: 3 });
  if (budgetUsedPct > 85 && physicalPct < 85) addRisk({ id: "r-cost", title: "Cost overrun exposure", detail: `${Math.round(budgetUsedPct)}% of budget consumed at ${physicalPct}% progress`, category: "cost", probability: budgetUsedPct > 100 ? 5 : 4, impact: 5 });
  if (overdueReceivables > 0) addRisk({ id: "r-ar", title: "Client payment delay", detail: `${fmtCr(overdueReceivables)} overdue`, category: "finance", probability: 4, impact: overdueReceivables > contractValue * 0.1 ? 5 : 3 });
  if (retentionHeld > contractValue * 0.05 && contractValue > 0) addRisk({ id: "r-ret", title: "High retention exposure", detail: `${fmtCr(retentionHeld)} held by client`, category: "finance", probability: 2, impact: 3 });
  if (openNcrs) addRisk({ id: "r-ncr", title: "Open quality NCRs", detail: `${openNcrs} open · ${lateNcrs.length} overdue`, category: "quality", probability: Math.min(5, 2 + lateNcrs.length), impact: b.ncrs.some((n) => !["closed", "rejected"].includes(String(n.status)) && ["critical", "major", "high"].includes(String(n.severity))) ? 4 : 2 });
  if (openIncidents) addRisk({ id: "r-hse", title: "Safety incidents under investigation", detail: `${openIncidents} open incident${openIncidents > 1 ? "s" : ""}`, category: "safety", probability: 3, impact: 5 });
  if (staleRfis.length) addRisk({ id: "r-rfi", title: "Unanswered RFIs blocking work", detail: `${staleRfis.length} open beyond 7 days`, category: "site", probability: 3, impact: 3 });
  if (manpowerAvg7 > 0 && manpowerToday < manpowerAvg7 * 0.6) addRisk({ id: "r-labour", title: "Labour shortage", detail: `Today ${manpowerToday} vs 7-day avg ${manpowerAvg7}`, category: "site", probability: 3, impact: 3 });
  if (procurement.indentsPending >= 3) addRisk({ id: "r-mat", title: "Material delay", detail: `${procurement.indentsPending} indents pending`, category: "procurement", probability: 3, impact: 3 });
  for (const a of b.alerts) addRisk({ id: `r-alert-${a.id}`, title: a.message || a.kind, detail: `Anomaly on ${a.metric}`, category: "cost", probability: 3, impact: a.severity === "high" || a.severity === "critical" ? 4 : 2 });
  risks.sort((a, c) => c.score - a.score);

  /* ---- activity (commercial + all) and site timeline ---- */
  const activity: ActivityItem[] = [];
  const push = (ts: string | null | undefined, text: string, category: Category, kind: string, id: string) => {
    if (ts) activity.push({ id, ts, text, category, kind });
  };
  for (const r of b.raBills) push(r.created_at ?? r.bill_date, `RA bill ${r.bill_no} ${r.status ?? "created"} · ${fmtCr(r.gross_value || r.amount)}`, "finance", "ra", `ra-${r.id}`);
  for (const i of b.gstInvoices) push(i.invoice_date, `Invoice ${i.invoice_no} ${i.status ?? ""} · ${fmtCr(i.total)}`, "finance", "inv", `inv-${i.id}`);
  for (const s of b.scBills) push(s.created_at ?? s.bill_date, `SC bill ${s.bill_no} ${s.status} · ${fmtCr(s.net_payable)}`, "subcontract", "sc", `sc-${s.id}`);
  for (const po of b.pos) push(po.created_at ?? po.po_date, `PO ${po.po_no ?? ""} ${po.status} · ${fmtCr(po.grand_total ?? po.total_amount)}`, "procurement", "po", `po-${po.id}`);
  for (const v of b.vendorInvoices) push(v.created_at ?? v.invoice_date, `Vendor invoice ${v.invoice_no} ${v.status} · ${fmtCr(v.total_amount)}`, "procurement", "vinv", `vinv-${v.id}`);
  for (const w of b.workOrders) push(w.created_at, `Work order ${w.wo_no} ${w.status ?? ""}${w.contractor ? " · " + w.contractor : ""}`, "subcontract", "wo", `wo-${w.id}`);
  for (const m of ms) if (num(m.completion_pct) >= 100) push(m.updated_at, `Milestone completed: ${m.name}`, "schedule", "ms", `ms-${m.id}`);
  for (const n of b.ncrs) push(n.raised_at, `NCR ${n.ncr_no ?? ""} raised (${n.severity})`, "quality", "ncr", `ncr-${n.id}`);
  for (const i of b.incidents) push(i.occurred_at, `HSE incident ${i.incident_no ?? ""} · ${i.incident_type} (${i.severity})`, "safety", "hse", `hse-${i.id}`);
  for (const s of b.snags) push(s.created_at, `Snag raised: ${s.title}`, "site", "snag", `snag-${s.id}`);
  for (const r of b.rfis) push(r.created_at, `RFI ${r.rfi_no ?? ""}: ${r.subject}`, "site", "rfi", `rfi-${r.id}`);
  activity.sort((a, c) => (a.ts > c.ts ? -1 : 1));

  const siteTimeline: ActivityItem[] = [];
  for (const d of b.dsr.slice(0, 10)) siteTimeline.push({ id: `dsr-${d.id}`, ts: d.report_date, text: `Daily site report ${d.status} · ${manpowerCount(d.manpower)} on site${d.weather ? " · " + d.weather : ""}`, category: "site", kind: d.status });
  for (const i of b.inspections.slice(0, 5)) siteTimeline.push({ id: `insp-${i.id}`, ts: i.performed_at, text: `QA inspection ${i.status}${i.score != null ? " · score " + i.score : ""}${i.location ? " · " + i.location : ""}`, category: "quality", kind: i.status });
  for (const t of b.toolbox.slice(0, 5)) siteTimeline.push({ id: `tbt-${t.id}`, ts: t.talk_date, text: `Toolbox talk: ${t.topic}`, category: "safety", kind: "completed" });
  for (const x of b.permits.slice(0, 5)) siteTimeline.push({ id: `ptw-${x.id}`, ts: x.valid_from, text: `Permit ${x.permit_no ?? ""} (${x.permit_type}) ${x.status}`, category: "safety", kind: x.status });
  siteTimeline.sort((a, c) => (a.ts > c.ts ? -1 : 1));

  return {
    contractValue, approvedBudget, actualExpense, materialCost, subcontractCost, equipmentCost, otherCost,
    committedCost, remainingBudget, budgetUsedPct,
    grossBilled, netBilled, retentionHeld, mobilizationRecovered, mobilizationReceived, billingPct,
    invoicedTotal, collected, outstanding, overdueReceivables, collectionPct,
    physicalPct, timePct, physVsTime, daysRemaining, elapsedDays, totalDays, isOverdue, health,
    milestones: { total: ms.length, completed: msCompleted.length, inProgress: msInProg.length, notStarted: msNotStarted.length, delayed: msDelayed.length, next: nextMs },
    progressSplit, trend, budgetChart,
    workItems: wi,
    manpowerToday, manpowerAvg7, manpowerSeries, dsrPendingApproval, dsrMissingToday,
    openSnags, openRfis, openNcrs, openIncidents, activePermits, expiringPermits, inspectionPassPct,
    wo, procurement,
    evm: b.evm ? { spi: b.evm.spi, cpi: b.evm.cpi, eac: b.evm.eac } : null,
    actions, risks, activity: activity.slice(0, 12), siteTimeline: siteTimeline.slice(0, 8),
  };
}

/* ------------------------------------------------------------------ */
/* Formatting helpers shared by the project screens                     */
/* ------------------------------------------------------------------ */

/** ₹ in crore/lakh with 2 decimals (matches the KPI tiles). */
export function fmtCr(n: number | null | undefined): string {
  const v = Number(n || 0);
  const abs = Math.abs(v);
  if (abs >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export const PROJECT_STATUSES = ["planning", "active", "on_hold", "completed", "closed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_STYLE: Record<string, string> = {
  planning: "bg-slate-500/10 text-slate-700 border-slate-500/30 dark:text-slate-300",
  active: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-400",
  on_hold: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
  completed: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-400",
  closed: "bg-zinc-500/10 text-zinc-700 border-zinc-500/30 dark:text-zinc-300",
};

export const HEALTH_STYLE: Record<ProjectMetrics["health"], { label: string; cls: string; dot: string }> = {
  not_started: { label: "Not started", cls: "bg-slate-500/10 text-slate-600 dark:text-slate-300", dot: "bg-slate-400" },
  on_track: { label: "On Track", cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", dot: "bg-emerald-500" },
  at_risk: { label: "At Risk", cls: "bg-amber-500/10 text-amber-700 dark:text-amber-400", dot: "bg-amber-500" },
  delayed: { label: "Delayed", cls: "bg-red-500/10 text-red-700 dark:text-red-400", dot: "bg-red-500" },
  completed: { label: "Completed", cls: "bg-sky-500/10 text-sky-700 dark:text-sky-400", dot: "bg-sky-500" },
};
