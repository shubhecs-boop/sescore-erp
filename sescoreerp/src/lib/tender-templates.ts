/** Shared shapes for tender category templates: bid form, costing sheet, SLA steps. */

export type BidFieldType = "text" | "textarea" | "number" | "currency" | "date" | "select" | "checkbox";

export interface BidFormField {
  key: string;
  label: string;
  type: BidFieldType;
  required?: boolean;
  options?: string[];
  help?: string;
}

export interface CostingRowTemplate {
  key: string;
  label: string;
  /** cost group, used for sub-totals */
  group: "direct" | "indirect" | "statutory" | "margin";
  /** percentage rows are computed on the direct cost sub-total */
  is_percent?: boolean;
  default_value?: number;
}

export interface TemplateStep {
  id?: string;
  template_id?: string;
  seq: number;
  name: string;
  role: string | null;
  sla_hours: number;
  requires_approval: boolean;
  approver_role: string | null;
  description: string | null;
  escalate_after_hours: number | null;
  escalate_to_role: string | null;
}

export interface TenderTemplate {
  id: string;
  name: string;
  tender_type: string | null;
  category: string | null;
  is_default: boolean;
  is_active: boolean;
  description: string | null;
  bid_form_schema: BidFormField[];
  costing_template: CostingRowTemplate[];
}

export const TEMPLATE_ROLES = [
  "tender_manager", "director", "project_manager", "accounts", "hr", "purchase_manager",
];

export const DEFAULT_BID_FORM: BidFormField[] = [
  { key: "bid_type", label: "Bid type", type: "select", options: ["Single cover", "Two cover", "Three cover"], required: true },
  { key: "evaluation", label: "Evaluation method", type: "select", options: ["L1 (lowest price)", "QCBS", "Least cost", "Rate contract"], required: true },
  { key: "consortium", label: "Consortium / JV bid", type: "checkbox" },
  { key: "validity_days", label: "Bid validity (days)", type: "number" },
  { key: "emd_mode", label: "EMD mode", type: "select", options: ["Bank guarantee", "DD / Pay order", "Online transfer", "Exempted"] },
  { key: "completion_period", label: "Completion period", type: "text", help: "e.g. 12 months from LOA" },
  { key: "scope_summary", label: "Scope summary", type: "textarea" },
  { key: "key_risks", label: "Key risks / deviations", type: "textarea" },
];

export const DEFAULT_COSTING: CostingRowTemplate[] = [
  { key: "material", label: "Material / goods", group: "direct" },
  { key: "labour", label: "Labour / manpower", group: "direct" },
  { key: "equipment", label: "Equipment & tools", group: "direct" },
  { key: "subcontract", label: "Subcontract / partner", group: "direct" },
  { key: "logistics", label: "Freight & logistics", group: "direct" },
  { key: "site_overhead", label: "Site overhead %", group: "indirect", is_percent: true, default_value: 5 },
  { key: "ho_overhead", label: "Head-office overhead %", group: "indirect", is_percent: true, default_value: 3 },
  { key: "finance_cost", label: "Finance / BG cost %", group: "statutory", is_percent: true, default_value: 1.5 },
  { key: "contingency", label: "Contingency %", group: "statutory", is_percent: true, default_value: 2 },
  { key: "margin", label: "Margin %", group: "margin", is_percent: true, default_value: 10 },
];

export const DEFAULT_STEPS: TemplateStep[] = [
  { seq: 1, name: "Identify & register tender", role: "tender_manager", sla_hours: 24, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 12, escalate_to_role: "director" },
  { seq: 2, name: "Eligibility & document review", role: "tender_manager", sla_hours: 48, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 24, escalate_to_role: "director" },
  { seq: 3, name: "Go / No-Go decision", role: "tender_manager", sla_hours: 24, requires_approval: true, approver_role: "director", description: null, escalate_after_hours: 12, escalate_to_role: "director" },
  { seq: 4, name: "Costing sheet prepared", role: "tender_manager", sla_hours: 72, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 24, escalate_to_role: "director" },
  { seq: 5, name: "Final pricing approval", role: "tender_manager", sla_hours: 24, requires_approval: true, approver_role: "director", description: null, escalate_after_hours: 8, escalate_to_role: "director" },
  { seq: 6, name: "Submit bid on portal", role: "tender_manager", sla_hours: 24, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 6, escalate_to_role: "director" },
];

export const FIRE_SAFETY_BID_FORM: BidFormField[] = [
  ...DEFAULT_BID_FORM,
  { key: "occupancy_class", label: "Occupancy class (NBC)", type: "select", options: ["Residential", "Commercial / Business", "Industrial", "Hospital / Institutional", "Assembly", "Mixed"] },
  { key: "building_height_m", label: "Building height (m)", type: "number" },
  { key: "built_up_area_sqm", label: "Built-up area (sq.m)", type: "number" },
  { key: "gujarat_fire_noc_scope", label: "Includes Gujarat FSPA & FSCA NOC scope", type: "checkbox" },
];

export const FIRE_SAFETY_STEPS: TemplateStep[] = [
  { seq: 1, name: "A) Tender Stage — Receive Drawings, BOQ, Specs & Scope", role: "tender_manager", sla_hours: 24, requires_approval: false, approver_role: null, description: "Verify tender drawings, BOQ, technical specifications and scope boundaries.", escalate_after_hours: 12, escalate_to_role: "director" },
  { seq: 2, name: "B) Tender Study & Site Review — Plans, Occupancy, Height, Area & Fire Reqs", role: "project_manager", sla_hours: 48, requires_approval: false, approver_role: null, description: "Review building plans, occupancy, height, area and Gujarat Fire Regulations.", escalate_after_hours: 24, escalate_to_role: "director" },
  { seq: 3, name: "Go / No-Go & Preliminary Design Sizing", role: "tender_manager", sla_hours: 24, requires_approval: true, approver_role: "director", description: null, escalate_after_hours: 12, escalate_to_role: "director" },
  { seq: 4, name: "Commercial BOQ & Costing Sheet", role: "tender_manager", sla_hours: 72, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 24, escalate_to_role: "director" },
  { seq: 5, name: "Final Pricing Approval", role: "tender_manager", sla_hours: 24, requires_approval: true, approver_role: "director", description: null, escalate_after_hours: 8, escalate_to_role: "director" },
  { seq: 6, name: "Submit Bid & Upload Acknowledgement", role: "tender_manager", sla_hours: 24, requires_approval: false, approver_role: null, description: null, escalate_after_hours: 6, escalate_to_role: "director" },
];

export function slugKey(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "field";
}

export interface CostingLine extends CostingRowTemplate {
  value: number;
}

export function computeCosting(lines: CostingLine[]) {
  const direct = lines.filter((l) => l.group === "direct" && !l.is_percent).reduce((s, l) => s + (Number(l.value) || 0), 0);
  const pct = (l: CostingLine) => (direct * (Number(l.value) || 0)) / 100;
  const amountFor = (l: CostingLine) => (l.is_percent ? pct(l) : Number(l.value) || 0);
  const indirect = lines.filter((l) => l.group === "indirect").reduce((s, l) => s + amountFor(l), 0);
  const statutory = lines.filter((l) => l.group === "statutory").reduce((s, l) => s + amountFor(l), 0);
  const cost = direct + indirect + statutory;
  const margin = lines.filter((l) => l.group === "margin").reduce((s, l) => s + amountFor(l), 0);
  return { direct, indirect, statutory, cost, margin, bidPrice: cost + margin, amountFor };
}
