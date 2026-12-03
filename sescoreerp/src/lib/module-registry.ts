import {
  ShoppingCart, Boxes, HardHat, Building2, FolderLock, Receipt, UserCheck,
  FileText, Calculator, Truck, ShieldCheck, Award, BarChart3, Wrench, MessageSquare,
} from "lucide-react";
import type { ComponentType } from "react";

export type Depth = "list" | "create" | "detail" | "workflow";
export type Status = "complete" | "partial" | "pending";

export interface SubPage {
  name: string;
  route: string;
  status: Status;
  depth: Depth[];
  notes?: string;
}

export interface ModuleEntry {
  key: string;
  name: string;
  icon: ComponentType<{ className?: string }>;
  subPages: SubPage[];
}

const ALL: Depth[] = ["list", "create", "detail", "workflow"];
const LC: Depth[] = ["list", "create"];
const LW: Depth[] = ["list", "workflow"];

export const MODULE_REGISTRY: ModuleEntry[] = [
  {
    key: "procurement", name: "Procurement", icon: ShoppingCart,
    subPages: [
      { name: "Hub", route: "/procurement", status: "complete", depth: ["list"] },
      { name: "Indents", route: "/procurement/indents", status: "complete", depth: ALL },
      { name: "RFQs", route: "/procurement/rfqs", status: "complete", depth: ALL },
      { name: "Purchase Orders", route: "/procurement/po", status: "complete", depth: ALL },
      { name: "GRNs", route: "/procurement/grn", status: "complete", depth: ALL },
      { name: "Rate Contracts", route: "/procurement/rate-contracts", status: "complete", depth: LC },
      { name: "Payment Aging", route: "/procurement/aging", status: "complete", depth: LW },
      { name: "Variance Approvals", route: "/procurement/variance-approvals", status: "complete", depth: LW },
    ],
  },
  {
    key: "tenders", name: "Tenders", icon: FileText,
    subPages: [
      { name: "Tenders List", route: "/tenders", status: "complete", depth: ALL },
      { name: "New Tender", route: "/tenders/new", status: "complete", depth: ["create"] },
      { name: "Calendar", route: "/tenders/calendar", status: "complete", depth: ["list"] },
      { name: "KPIs", route: "/tenders/kpi", status: "complete", depth: ["list"] },
      { name: "Competitors", route: "/tenders/competitors", status: "complete", depth: LC },
      { name: "EMD / BG", route: "/tenders/emd", status: "complete", depth: LC },
      { name: "Portals", route: "/tenders/portals", status: "complete", depth: LC },
      { name: "Portal Setup", route: "/tenders/portals/setup", status: "complete", depth: ["create", "workflow"] },
      { name: "Scrape History", route: "/tenders/scrape-history", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "boq", name: "BOQ & Estimation", icon: Calculator,
    subPages: [
      { name: "BOQ Workspace", route: "/boq", status: "complete", depth: ALL },
      { name: "BBS", route: "/bbs", status: "complete", depth: LC },
    ],
  },
  {
    key: "vendors", name: "Vendors", icon: Truck,
    subPages: [
      { name: "Vendor Master", route: "/vendors", status: "complete", depth: ALL },
      { name: "Vendor Scorecards", route: "/vendors/scorecard", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "inventory", name: "Inventory & Warehouse", icon: Boxes,
    subPages: [
      { name: "Hub", route: "/inventory", status: "complete", depth: ["list"] },
      { name: "Items", route: "/inventory/items", status: "complete", depth: ALL },
      { name: "Warehouses", route: "/inventory/warehouses", status: "complete", depth: LC },
      { name: "Stock Transfers", route: "/inventory/transfers", status: "complete", depth: ["list", "create", "workflow"] },
      { name: "Movements", route: "/inventory/movements", status: "complete", depth: ["list"] },
      { name: "Batches", route: "/inventory/batches", status: "complete", depth: LC },
      { name: "Serials", route: "/inventory/serials", status: "complete", depth: LC },
      { name: "Stock Count", route: "/inventory/stock-count", status: "complete", depth: ["list", "create", "workflow"] },
      { name: "Stores Indents", route: "/inventory/stores-indents", status: "complete", depth: ALL },
      { name: "Reorder", route: "/inventory/reorder", status: "complete", depth: ["list"] },
      { name: "Valuation", route: "/inventory/valuation", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "projects", name: "Project Execution", icon: HardHat,
    subPages: [
      { name: "Projects List", route: "/projects", status: "complete", depth: ["list"] },
      { name: "Project Cockpit", route: "/projects/$projectId/cockpit", status: "complete", depth: ["detail"] },
      { name: "DSR", route: "/projects/$projectId/dsr", status: "complete", depth: ALL },
      { name: "Milestones", route: "/projects/$projectId/milestones", status: "complete", depth: ALL },
      { name: "Work Orders", route: "/projects/$projectId/work-orders", status: "complete", depth: ALL },
      { name: "RA Bills", route: "/projects/$projectId/ra-bills", status: "complete", depth: ALL },
      { name: "Subcontractor Bills", route: "/projects/$projectId/sc-bills", status: "complete", depth: ALL },
      { name: "Back Charges", route: "/projects/$projectId/back-charges", status: "complete", depth: ALL },
      { name: "Retention", route: "/projects/$projectId/retention", status: "complete", depth: LW },
      { name: "Gallery", route: "/projects/$projectId/gallery", status: "complete", depth: LC },
      { name: "Drawings", route: "/drawings", status: "complete", depth: ALL },
      { name: "Design Flow (A–R)", route: "/design-flow", status: "complete", depth: ALL },
      { name: "Project Design & Fire NOC", route: "/projects/$projectId/design-flow", status: "complete", depth: ALL },
      { name: "Snags", route: "/snags", status: "complete", depth: ALL },
      { name: "RFIs", route: "/field/rfis", status: "complete", depth: ALL },
      { name: "Material Reconciliation", route: "/material-reconciliation", status: "complete", depth: ["list"] },
      { name: "Handover", route: "/handover", status: "complete", depth: ALL },
    ],
  },
  {
    key: "subcontractors", name: "Subcontractors", icon: Wrench,
    subPages: [
      { name: "Subcontractors", route: "/subcontractors", status: "complete", depth: ALL },
      { name: "Work Orders", route: "/subcontractors/work-orders", status: "complete", depth: ALL },
      { name: "RA Bills", route: "/subcontractors/ra-bills", status: "complete", depth: ALL },
      { name: "Back Charges", route: "/subcontractors/back-charges", status: "complete", depth: LC },
      { name: "Retention", route: "/subcontractors/retention", status: "complete", depth: LW },
    ],
  },
  {
    key: "equipment", name: "Plant & Equipment", icon: Truck,
    subPages: [
      { name: "Register", route: "/equipment", status: "complete", depth: ALL },
      { name: "Maintenance", route: "/equipment/maintenance", status: "complete", depth: ALL },
      { name: "Maintenance Report", route: "/equipment/maintenance-report", status: "complete", depth: ["list"] },
      { name: "Breakdowns", route: "/equipment/breakdowns", status: "complete", depth: LC },
      { name: "Fuel Logs", route: "/equipment/fuel", status: "complete", depth: LC },
      { name: "Fuel Variance", route: "/equipment/fuel-variance", status: "complete", depth: ["list"] },
      { name: "Transfers", route: "/equipment/transfers", status: "complete", depth: ["list", "create", "workflow"] },
      { name: "Rentals", route: "/equipment/rentals", status: "complete", depth: LC },
      { name: "Utilization", route: "/equipment/utilization", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "crm", name: "CRM", icon: Building2,
    subPages: [
      { name: "Hub & Analytics", route: "/crm", status: "complete", depth: ["list"] },
      { name: "Clients", route: "/crm/clients", status: "complete", depth: ALL },
      { name: "Lead Pipeline", route: "/crm/leads", status: "complete", depth: ALL },
      { name: "Quotations", route: "/crm/quotations", status: "complete", depth: ALL },
      { name: "Contracts", route: "/crm/contracts", status: "complete", depth: LC },
      { name: "Complaints", route: "/crm/complaints", status: "complete", depth: ALL },
    ],
  },
  {
    key: "dms", name: "Document Management", icon: FolderLock,
    subPages: [
      { name: "DMS Hub", route: "/dms", status: "complete", depth: ALL },
    ],
  },
  {
    key: "finance", name: "Finance & Compliance", icon: Receipt,
    subPages: [
      { name: "Finance Board", route: "/finance", status: "complete", depth: ["list"] },
      { name: "Sales Invoices", route: "/finance/sales-invoices", status: "complete", depth: ALL },
      { name: "Vendor Bills", route: "/finance/bills", status: "complete", depth: ALL },
      { name: "Credit / Debit Notes", route: "/finance/credit-debit-notes", status: "complete", depth: LC },
      { name: "Bank Accounts", route: "/finance/bank-accounts", status: "complete", depth: LC },
      { name: "Bank Reconciliation", route: "/finance/bank-reconciliation", status: "complete", depth: ["list", "workflow"] },
      { name: "Advances", route: "/finance/advances", status: "complete", depth: LC },
      { name: "Aging", route: "/finance/aging", status: "complete", depth: ["list"] },
      { name: "Budget vs Actual", route: "/finance/budget-vs-actual", status: "complete", depth: ["list"] },
      { name: "Project P&L", route: "/finance/project-pnl", status: "complete", depth: ["list"] },
      { name: "Chart of Accounts", route: "/finance/chart-of-accounts", status: "complete", depth: LC },
      { name: "Journal", route: "/finance/journal", status: "complete", depth: ALL },
      { name: "Period Close", route: "/finance/period-close", status: "complete", depth: LW },
      { name: "Fixed Assets", route: "/finance/fixed-assets", status: "complete", depth: ALL },
      { name: "TDS / TCS", route: "/finance/tds-tcs", status: "complete", depth: ["list"] },
      { name: "GST Returns", route: "/finance/gst-returns", status: "complete", depth: ["list"] },
      { name: "GST Summary", route: "/finance/gst-summary", status: "complete", depth: ["list"] },
      { name: "Reports", route: "/finance/reports", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "hrms", name: "HRMS", icon: UserCheck,
    subPages: [
      { name: "HR Overview", route: "/hrms", status: "complete", depth: ["list"] },
      { name: "Employees", route: "/hrms/employees", status: "complete", depth: ALL },
      { name: "Org Chart", route: "/hrms/org-chart", status: "complete", depth: ["list"] },
      { name: "My Day", route: "/hrms/my-day", status: "complete", depth: ["list"] },
      { name: "Field Punch", route: "/hrms/punch", status: "complete", depth: ["create", "workflow"] },
      { name: "Attendance", route: "/hrms/attendance", status: "complete", depth: ["list"] },
      { name: "Team Attendance", route: "/hrms/team-attendance", status: "complete", depth: ["list"] },
      { name: "Regularization", route: "/hrms/regularization", status: "complete", depth: LW },
      { name: "Live Map", route: "/hrms/live-map", status: "complete", depth: ["list"] },
      { name: "Sites", route: "/hrms/sites", status: "complete", depth: LC },
      { name: "Shifts", route: "/hrms/shifts", status: "complete", depth: LC },
      { name: "Leave", route: "/hrms/leave", status: "complete", depth: ALL },
      { name: "Leave Report", route: "/hrms/leave/report", status: "complete", depth: ["list"] },
      { name: "Holidays", route: "/hrms/holidays", status: "complete", depth: LC },
      { name: "Travel", route: "/hrms/travel", status: "complete", depth: ALL },
      { name: "Expense Claims", route: "/hrms/expense-claims", status: "complete", depth: ALL },
      { name: "Loans", route: "/hrms/loans", status: "complete", depth: LC },
      { name: "Assets", route: "/hrms/assets", status: "complete", depth: ALL },
      { name: "Helpdesk", route: "/hrms/helpdesk", status: "complete", depth: ALL },
      { name: "Skills", route: "/hrms/skills", status: "complete", depth: LC },
      { name: "Learning", route: "/hrms/learning", status: "complete", depth: LC },
      { name: "Recruitment", route: "/hrms/recruitment", status: "complete", depth: ALL },
      { name: "Lifecycle", route: "/hrms/lifecycle", status: "complete", depth: LC },
      { name: "Payroll", route: "/hrms/payroll", status: "complete", depth: ALL },
      { name: "Payroll Components", route: "/hrms/payroll-components", status: "complete", depth: LC },
      { name: "Payroll Approvals", route: "/hrms/payroll/approvals", status: "complete", depth: LW },
      { name: "Bank Export", route: "/hrms/payroll/bank-export", status: "complete", depth: LW },
      { name: "My Payslips", route: "/hrms/my-payslips", status: "complete", depth: ["list"] },
      { name: "Form 16", route: "/hrms/form16", status: "complete", depth: LC },
      { name: "Income Tax", route: "/hrms/income-tax", status: "complete", depth: ["list"] },
      { name: "Tax Declarations", route: "/hrms/tax-declarations", status: "complete", depth: LC },
      { name: "Statutory", route: "/hrms/statutory", status: "complete", depth: ["list"] },
      { name: "FnF Settlements", route: "/hrms/fnf", status: "complete", depth: LW },
      { name: "Appraisals", route: "/hrms/appraisals", status: "complete", depth: ALL },
    ],
  },
  {
    key: "hse", name: "HSE & Quality", icon: ShieldCheck,
    subPages: [
      { name: "HSE Hub", route: "/hse", status: "complete", depth: ["list"] },
      { name: "Incidents", route: "/hse/incidents", status: "complete", depth: ALL },
      { name: "Permits", route: "/hse/permits", status: "complete", depth: LC },
      { name: "Induction", route: "/hse/induction", status: "complete", depth: LC },
      { name: "Toolbox Talks", route: "/hse/toolbox", status: "complete", depth: LC },
      { name: "Quality Hub", route: "/quality", status: "complete", depth: ["list"] },
      { name: "Inspections", route: "/quality/inspections", status: "complete", depth: ALL },
      { name: "NCRs", route: "/quality/ncrs", status: "complete", depth: ALL },
      { name: "Templates", route: "/quality/templates", status: "complete", depth: LC },
      { name: "HSE & Quality Combined", route: "/hse-quality", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "analytics", name: "Analytics", icon: BarChart3,
    subPages: [
      { name: "Exec Dashboard", route: "/analytics", status: "complete", depth: ["list"] },
      { name: "Cashflow", route: "/analytics/cashflow", status: "complete", depth: ["list"] },
      { name: "Exceptions", route: "/analytics/exceptions", status: "complete", depth: ["list"] },
      { name: "Weekly Digest", route: "/analytics/digest", status: "complete", depth: ["list"] },
      { name: "Anomalies", route: "/analytics/anomalies", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "chat", name: "Chat", icon: MessageSquare,
    subPages: [
      { name: "Office Chat", route: "/chat", status: "complete", depth: ALL },
      { name: "Chat Admin", route: "/chat/admin", status: "complete", depth: ["list"] },
    ],
  },
  {
    key: "admin", name: "Administration", icon: ShieldCheck,
    subPages: [
      { name: "Users & Roles", route: "/admin/users", status: "complete", depth: ALL },
      { name: "Vendor Users", route: "/admin/vendor-users", status: "complete", depth: LC },
      { name: "Permissions", route: "/admin/permissions", status: "complete", depth: ["list"] },
      { name: "Role Matrix", route: "/admin/role-matrix", status: "complete", depth: ["list"] },
      { name: "Companies", route: "/admin/companies", status: "complete", depth: LC },
      { name: "Branches", route: "/admin/branches", status: "complete", depth: LC },
      { name: "Cost Centres", route: "/admin/cost-centres", status: "complete", depth: LC },
      { name: "Number Series", route: "/admin/number-series", status: "complete", depth: LC },
      { name: "Masters", route: "/admin/masters", status: "complete", depth: LC },
      { name: "Branding", route: "/admin/branding", status: "complete", depth: ["list"] },
      { name: "Email Templates", route: "/admin/email-templates", status: "complete", depth: LC },
      { name: "Integrations", route: "/admin/integrations", status: "complete", depth: LC },
      { name: "Import / Export", route: "/admin/import-export", status: "complete", depth: ["list"] },
      { name: "Audit Log", route: "/admin/audit", status: "complete", depth: ["list"] },
      { name: "Workflows", route: "/admin/workflows", status: "complete", depth: ["list"] },
      { name: "Reports", route: "/admin/reports", status: "complete", depth: LC },
      { name: "Module Status", route: "/admin/module-status", status: "complete", depth: ["list"] },
    ],
  },
];

export function deriveStatus(sub: SubPage[]): Status {
  if (sub.every((s) => s.status === "complete")) return "complete";
  if (sub.every((s) => s.status === "pending")) return "pending";
  return "partial";
}

export function completionPct(sub: SubPage[]): number {
  if (!sub.length) return 0;
  const score = sub.reduce((acc, s) => acc + (s.status === "complete" ? 1 : s.status === "partial" ? 0.5 : 0), 0);
  return Math.round((score / sub.length) * 100);
}
