/**
 * Design Flow Chart specification (Stages A-R, excluding J per source design doc)
 * covering Fire & Life Safety Engineering + Gujarat FSPA & FSCA statutory workflow.
 */

export type DesignStageCode =
  | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I"
  | "K" | "L" | "M" | "N" | "O" | "P" | "Q" | "R";

export type DesignPhase =
  | "tender_input"
  | "engineering"
  | "fspa"
  | "execution"
  | "fsca"
  | "closeout";

export type DesignStageStatus =
  | "pending"
  | "in_progress"
  | "submitted"
  | "observations"
  | "approved"
  | "completed"
  | "na";

export interface DesignStageDef {
  code: DesignStageCode;
  sortOrder: number;
  phase: DesignPhase;
  title: string;
  subtitle: string;
  defaultRole: string;
  isDecision?: boolean;
  isLoopTarget?: boolean;
  loopNote?: string;
}

export const DESIGN_PHASES: { key: DesignPhase; label: string; badgeClass: string }[] = [
  { key: "tender_input", label: "1. Tender Design Input (A–B)", badgeClass: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-300" },
  { key: "engineering", label: "2. Fire Engineering (C–D)", badgeClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30 dark:text-indigo-300" },
  { key: "fspa", label: "3. Gujarat FSPA Approval (E–I)", badgeClass: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300" },
  { key: "execution", label: "4. Shop Drawings & MEP Coord (K–L)", badgeClass: "bg-violet-500/10 text-violet-700 border-violet-500/30 dark:text-violet-300" },
  { key: "fsca", label: "5. Gujarat FSCA & Inspection (M–Q)", badgeClass: "bg-orange-500/10 text-orange-700 border-orange-500/30 dark:text-orange-300" },
  { key: "closeout", label: "6. As-Built & Handover (R)", badgeClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300" },
];

export const DESIGN_STAGES: DesignStageDef[] = [
  {
    code: "A",
    sortOrder: 1,
    phase: "tender_input",
    title: "Tender Stage",
    subtitle: "Receive Tender Drawings, BOQ, Specifications & Scope",
    defaultRole: "tender_manager",
  },
  {
    code: "B",
    sortOrder: 2,
    phase: "tender_input",
    title: "Tender Study & Site Review",
    subtitle: "Study Building Plans, Occupancy, Height, Area & Fire Requirements",
    defaultRole: "tender_manager",
  },
  {
    code: "C",
    sortOrder: 3,
    phase: "engineering",
    title: "Preliminary Fire Design",
    subtitle: "Hydrant, Sprinkler, Fire Alarm, Pump Room, Tank & Smoke Management",
    defaultRole: "project_manager",
  },
  {
    code: "D",
    sortOrder: 4,
    phase: "engineering",
    title: "Detailed Engineering Design",
    subtitle: "Hydraulic Calculations, Pump Head, Flow, Pressure & Equipment Sizing",
    defaultRole: "project_manager",
  },
  {
    code: "E",
    sortOrder: 5,
    phase: "fspa",
    title: "Statutory Fire Drawings",
    subtitle: "Prepare Fire Safety Plans as per Applicable Gujarat Regulations",
    defaultRole: "project_manager",
  },
  {
    code: "F",
    sortOrder: 6,
    phase: "fspa",
    title: "FSPA Application",
    subtitle: "Upload Drawings, Forms, Checklist & Supporting Documents",
    defaultRole: "project_manager",
    isLoopTarget: true,
  },
  {
    code: "G",
    sortOrder: 7,
    phase: "fspa",
    title: "FSPA Approved",
    subtitle: "Decision gate: Approved (→ I) or Observations Raised (→ H)",
    defaultRole: "project_manager",
    isDecision: true,
    loopNote: "If observations raised -> H -> F",
  },
  {
    code: "H",
    sortOrder: 8,
    phase: "fspa",
    title: "Resolve Observations / Revise Drawing",
    subtitle: "Address Fire Dept scrutiny remarks, revise drawings & resubmit to F",
    defaultRole: "project_manager",
    loopNote: "Loops back to F (FSPA Application)",
  },
  {
    code: "I",
    sortOrder: 9,
    phase: "fspa",
    title: "FSPA Approval Received",
    subtitle: "Official FSPA Approval NOC & stamped drawings logged",
    defaultRole: "project_manager",
  },
  {
    code: "K",
    sortOrder: 10,
    phase: "execution",
    title: "Shop Drawing Preparation",
    subtitle: "Floor-wise Layout, Riser Diagram, Sections & Equipment Details",
    defaultRole: "project_manager",
  },
  {
    code: "L",
    sortOrder: 11,
    phase: "execution",
    title: "Coordination & Approval",
    subtitle: "Architect, Structure, HVAC, Electrical & Plumbing Sign-off",
    defaultRole: "project_manager",
  },
  {
    code: "M",
    sortOrder: 12,
    phase: "fsca",
    title: "FSCA Application",
    subtitle: "Upload Compliance Documents, Test Reports & Required Certificates",
    defaultRole: "project_manager",
  },
  {
    code: "N",
    sortOrder: 13,
    phase: "fsca",
    title: "Fire Department Inspection",
    subtitle: "Schedule & record Fire Dept site inspection and testing witness",
    defaultRole: "site_engineer",
    isLoopTarget: true,
  },
  {
    code: "O",
    sortOrder: 14,
    phase: "fsca",
    title: "FSCA Submission",
    subtitle: "Final compliance submission post-inspection (or P if observations)",
    defaultRole: "project_manager",
    isDecision: true,
    loopNote: "If observations raised -> P -> N",
  },
  {
    code: "P",
    sortOrder: 15,
    phase: "fsca",
    title: "Resolve Observations & Complete Compliance",
    subtitle: "Rectify inspection observations, upload proof & loop back to N / O",
    defaultRole: "site_engineer",
    loopNote: "Loops back to N (Inspection) / O (Submission)",
  },
  {
    code: "Q",
    sortOrder: 16,
    phase: "fsca",
    title: "FSCA Approval",
    subtitle: "Final Fire Safety Certificate (Fire NOC) issued & validity tracked",
    defaultRole: "project_manager",
  },
  {
    code: "R",
    sortOrder: 17,
    phase: "closeout",
    title: "As-Built Drawings",
    subtitle: "Final Installed Routing, Riser, O&M Schedules & Handover Closure",
    defaultRole: "project_manager",
  },
];

export const STAGE_STATUS_META: Record<
  DesignStageStatus,
  { label: string; badgeClass: string; nodeClass: string }
> = {
  pending: {
    label: "Pending",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-900 dark:text-slate-300",
    nodeClass: "border-slate-300 bg-card text-foreground",
  },
  in_progress: {
    label: "In Progress",
    badgeClass: "bg-sky-500/15 text-sky-700 border-sky-500/40 dark:text-sky-300",
    nodeClass: "border-sky-500 bg-sky-500/10 text-foreground",
  },
  submitted: {
    label: "Submitted",
    badgeClass: "bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300",
    nodeClass: "border-amber-500 bg-amber-500/10 text-foreground",
  },
  observations: {
    label: "Observations",
    badgeClass: "bg-rose-500/15 text-rose-700 border-rose-500/40 dark:text-rose-300",
    nodeClass: "border-rose-500 bg-rose-500/10 text-foreground",
  },
  approved: {
    label: "Approved",
    badgeClass: "bg-emerald-500/15 text-emerald-700 border-emerald-500/40 dark:text-emerald-300",
    nodeClass: "border-emerald-500 bg-emerald-500/10 text-foreground",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-emerald-600 text-white border-emerald-700",
    nodeClass: "border-emerald-600 bg-emerald-500/15 text-foreground",
  },
  na: {
    label: "N/A",
    badgeClass: "bg-muted text-muted-foreground border-border",
    nodeClass: "border-dashed border-muted-foreground/40 bg-muted/40 text-muted-foreground",
  },
};

export const FIRE_SUBSYSTEMS = [
  { key: "hydrant", label: "External & Internal Hydrant System", defaultStd: "IS 3844 / NBC Part IV" },
  { key: "sprinkler", label: "Automatic Sprinkler System", defaultStd: "IS 15105 / NFPA 13" },
  { key: "fire_alarm", label: "Fire Detection & Alarm / PA System", defaultStd: "IS 2189 / NFPA 72" },
  { key: "pump_room", label: "Fire Pump Room (Main / Jockey / Diesel)", defaultStd: "IS 15301 / NBC Part IV" },
  { key: "fire_tank", label: "Static Fire Water Storage (UG & Terrace)", defaultStd: "NBC Part IV / GDCR" },
  { key: "smoke_management", label: "Smoke Management & Pressurization", defaultStd: "NBC Part IV / ASHRAE" },
] as const;

export const COORDINATION_DISCIPLINES = [
  "Architect",
  "Structure",
  "HVAC",
  "Electrical",
  "Plumbing",
] as const;

export const OCCUPANCY_CLASSES = [
  "Residential (Group A)",
  "Educational (Group B)",
  "Institutional / Hospital (Group C)",
  "Assembly (Group D)",
  "Business / Commercial (Group E)",
  "Mercantile / Mall (Group F)",
  "Industrial (Group G)",
  "Storage / Warehouse (Group H)",
  "Hazardous (Group J)",
  "Mixed Occupancy",
] as const;

export const DRAWING_DISCIPLINES = [
  "Fire Hydrant",
  "Fire Sprinkler",
  "Fire Alarm & Detection",
  "Fire Pump Room",
  "Smoke Management",
  "Fire Protection (General)",
  "Architectural",
  "Structural",
  "MEP",
  "HVAC",
  "Electrical",
  "Plumbing",
  "Civil",
] as const;

export const DRAWING_STAGE_CATEGORIES = [
  { value: "tender", label: "A) Tender Drawing" },
  { value: "preliminary", label: "C) Preliminary Design" },
  { value: "statutory_fspa", label: "E) Statutory Fire Plan (FSPA)" },
  { value: "shop", label: "K) Shop Drawing" },
  { value: "coordination", label: "L) Coordinated Drawing" },
  { value: "for_construction", label: "GFC / For Construction" },
  { value: "for_review", label: "For Review" },
  { value: "as_built", label: "R) As-Built Drawing" },
  { value: "superseded", label: "Superseded" },
] as const;

export const DEFAULT_FSPA_CHECKLIST = [
  { key: "fspa_form", label: "Duly filled FSPA Application Form (Gujarat Fire Safety Portal)", done: false },
  { key: "architect_plans", label: "Approved Architectural / Building Plans & Site Plan", done: false },
  { key: "fire_safety_plans", label: "Statutory Fire Safety Plans (Floor Plans, Refuge, Escape Routes)", done: false },
  { key: "hydraulic_calc", label: "Hydraulic Calculation & Pump / Tank Sizing Sheet", done: false },
  { key: "undertaking", label: "Owner / Architect / Fire Consultant Undertaking & Checklist", done: false },
  { key: "fee_receipt", label: "Scrutiny Fee Payment Receipt", done: false },
];

export const DEFAULT_FSCA_CHECKLIST = [
  { key: "fspa_copy", label: "Copy of Approved FSPA Plan & Approval Letter", done: false },
  { key: "hydro_test", label: "Hydrant & Sprinkler Hydrostatic Pressure Test Report", done: false },
  { key: "pump_test", label: "Fire Pump Flow, Head & Auto-Start Commissioning Report", done: false },
  { key: "alarm_test", label: "Fire Detection, Alarm & PA Loop Integrity Test Report", done: false },
  { key: "electrical_cert", label: "Electrical & DG Back-up Interlock Compliance Certificate", done: false },
  { key: "oem_certs", label: "UL/FM/ISI OEM Test Certificates & Extinguisher Refill Tags", done: false },
  { key: "as_built_draft", label: "Site Installation Photographs & Compliance Affidavit", done: false },
];

export function stageDefByCode(code: string): DesignStageDef | undefined {
  return DESIGN_STAGES.find((s) => s.code === code);
}
