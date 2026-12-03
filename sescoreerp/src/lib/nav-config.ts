import {
  LayoutDashboard, FileText, Calculator, ShoppingCart, HardHat, Boxes,
  Users, Receipt, Building2, FolderLock, Map, MapPin, UserCheck, CalendarDays,
  Wallet, Award, ListTree, Truck, ShieldCheck, Bot, Banknote, History, Camera, Clock,
  ClipboardList, FileQuestion, FileCheck2, PackageCheck, FileSignature, Bell, HardDrive,
  ShieldAlert, Megaphone, ListChecks, AlertCircle, MessageSquare, AlertOctagon,
  Briefcase, Gauge, Settings, Wrench, Building, Hammer, BookOpen, BarChart3, Fuel,
  ScrollText, Sun, UserPlus, Laptop, GraduationCap, Network, ClipboardCheck, Plane, Flame,
} from "lucide-react";
import type { ComponentType } from "react";
import type { AppRole } from "@/hooks/use-auth";

export interface NavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  roles?: AppRole[]; // empty = everyone signed-in
  children?: NavItem[]; // optional nested sub-menu
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * Sidebar navigation
 * - Top level = "Sections" (e.g. Overview, Procurement, HR, Finance...)
 * - 2nd level = parent modules (a clickable landing page) that may carry children
 * - 3rd level = sub-pages of that module
 *
 * Rules:
 * - Each parent's `to` is the module landing page so clicking the parent goes there
 * - `children` are the operational sub-pages (List/Approvals/Reports/Settings)
 * - `roles`, when set, hides the item for everyone outside those roles
 * - If every child of a parent is filtered out by roles, the parent still shows
 *   provided the user has access to its own `to` (handled at render time)
 */
const R = {
  TENDER: ["super_admin","admin","tender_manager"] as AppRole[],
  TENDER_PM: ["super_admin","admin","tender_manager","project_manager"] as AppRole[],
  PROC: ["super_admin","admin","purchase_manager","accounts","store_keeper","project_manager"] as AppRole[],
  PROC_CORE: ["super_admin","admin","purchase_manager","accounts"] as AppRole[],
  VENDORS: ["super_admin","admin","purchase_manager","accounts"] as AppRole[],
  INV: ["super_admin","admin","store_keeper","purchase_manager","project_manager"] as AppRole[],
  PROJ: ["super_admin","admin","director","project_manager","accounts","site_engineer"] as AppRole[],
  SUBC: ["super_admin","admin","project_manager","accounts"] as AppRole[],
  FIELD: ["super_admin","admin","project_manager","site_engineer","store_keeper"] as AppRole[],
  EQUIP: ["super_admin","admin","project_manager","store_keeper","site_engineer","accounts"] as AppRole[],
  HSE: ["super_admin","admin","project_manager","site_engineer","hr"] as AppRole[],
  QUAL: ["super_admin","admin","project_manager","site_engineer"] as AppRole[],
  HR: ["super_admin","admin","hr"] as AppRole[],
  HR_PM: ["super_admin","admin","hr","project_manager"] as AppRole[],
  PAYROLL: ["super_admin","admin","hr","accounts"] as AppRole[],
  FIN: ["super_admin","admin","accounts"] as AppRole[],
  ANALYTICS: ["super_admin","admin","accounts","project_manager"] as AppRole[],
  ADMIN: ["super_admin","admin"] as AppRole[],
};

export const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Command Center", to: "/dashboard", icon: LayoutDashboard },
      { label: "Inbox", to: "/notifications", icon: Bell },
      { label: "Announcements", to: "/announcements", icon: Megaphone },
      { label: "Office Chat", to: "/chat", icon: MessageSquare },
    ],
  },
  {
    label: "Field Operations",
    items: [
      {
        label: "Field Ops (Mobile)", to: "/field", icon: HardHat, roles: R.FIELD,
        children: [
          { label: "RFIs", to: "/field/rfis", icon: FileQuestion, roles: R.FIELD },
          { label: "Site Report (Offline)", to: "/dsr/offline", icon: ScrollText, roles: R.FIELD },
        ],
      },
      { label: "Field Punch", to: "/hrms/punch", icon: Camera },
    ],
  },
  {
    label: "Tenders & Bidding",
    items: [
      {
        label: "Tenders", to: "/tenders", icon: FileText, roles: R.TENDER,
        children: [
          { label: "Calendar", to: "/tenders/calendar", icon: CalendarDays, roles: R.TENDER },
          { label: "KPIs", to: "/tenders/kpi", icon: Gauge, roles: R.TENDER },
          { label: "Competitor Intel", to: "/tenders/competitors", icon: BarChart3, roles: R.TENDER },
          { label: "EMD / BG Tracker", to: "/tenders/emd", icon: ShieldCheck, roles: R.TENDER },
        ],
      },
      {
        label: "Tender Portals", to: "/tenders/portals", icon: Bot, roles: R.TENDER,
        children: [
          { label: "Portal Setup", to: "/tenders/portals/setup", icon: Settings, roles: R.TENDER },
          { label: "Scrape History", to: "/tenders/scrape-history", icon: History, roles: R.TENDER },
        ],
      },
      { label: "BOQ & Estimation", to: "/boq", icon: Calculator, roles: R.TENDER_PM },
      { label: "Tender Templates", to: "/tenders/workflow-templates", icon: ListChecks, roles: R.TENDER },
    ],
  },
  {
    label: "Procurement",
    items: [
      {
        label: "Procurement Hub", to: "/procurement", icon: ShoppingCart, roles: R.PROC,
        children: [
          { label: "Indents", to: "/procurement/indents", icon: ClipboardList, roles: R.PROC },
          { label: "RFQs", to: "/procurement/rfqs", icon: FileQuestion, roles: ["super_admin","admin","purchase_manager"] },
          { label: "Purchase Orders", to: "/procurement/po", icon: FileCheck2, roles: R.PROC_CORE },
          { label: "GRNs", to: "/procurement/grn", icon: PackageCheck, roles: ["super_admin","admin","purchase_manager","store_keeper"] },
          { label: "Payment Aging & 3-Way Match", to: "/procurement/aging", icon: Wallet, roles: ["super_admin","admin","accounts","purchase_manager"] },
          { label: "Variance Approvals", to: "/procurement/variance-approvals", icon: ShieldCheck, roles: ["super_admin","admin","accounts","purchase_manager"] },
          { label: "Rate-Running Contracts", to: "/procurement/rate-contracts", icon: FileSignature, roles: ["super_admin","admin","purchase_manager","accounts"] },
        ],
      },
      { label: "Vendors", to: "/vendors", icon: Truck, roles: R.VENDORS, children: [
        { label: "Vendor Scorecard", to: "/vendors/scorecard", icon: Award, roles: R.VENDORS },
      ] },
    ],
  },
  {
    label: "Inventory",
    items: [
      {
        label: "Inventory", to: "/inventory", icon: Boxes, roles: R.INV,
        children: [
          { label: "Items", to: "/inventory/items", icon: Boxes, roles: R.INV },
          { label: "Warehouses", to: "/inventory/warehouses", icon: Building, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
          { label: "Stock Transfers", to: "/inventory/transfers", icon: Truck, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
          { label: "Stock Movements", to: "/inventory/movements", icon: History, roles: R.INV },
          { label: "Reorder Suggestions", to: "/inventory/reorder", icon: ShieldCheck, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
          { label: "Serials & MAC", to: "/inventory/serials", icon: ListTree, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
          { label: "Stores Indents (Site)", to: "/inventory/stores-indents", icon: ClipboardList, roles: R.INV },
          { label: "Physical / Cycle Count", to: "/inventory/stock-count", icon: ClipboardCheck, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
          { label: "Valuation Report", to: "/inventory/valuation", icon: BarChart3, roles: ["super_admin","admin","store_keeper","purchase_manager","accounts"] },
          { label: "Batches / Expiry", to: "/inventory/batches", icon: CalendarDays, roles: ["super_admin","admin","store_keeper","purchase_manager"] },
        ],
      },
    ],
  },
  {
    label: "Projects & Subcontractors",
    items: [
      { label: "Projects", to: "/projects", icon: Briefcase, roles: R.PROJ },
      { label: "Design & Fire NOC (A–R)", to: "/design-flow", icon: Flame, roles: ["super_admin","admin","director","tender_manager","project_manager","site_engineer"] },
      { label: "Glossary", to: "/projects/glossary", icon: BookOpen, roles: R.PROJ },
      {
        label: "Site Execution", to: "/snags", icon: ClipboardCheck, roles: R.PROJ,
        children: [
          { label: "Snag / Punch List", to: "/snags", icon: ListChecks, roles: R.PROJ },
          { label: "Drawing Register", to: "/drawings", icon: FileText, roles: R.PROJ },
          { label: "Bar Bending Schedule", to: "/bbs", icon: Hammer, roles: R.PROJ },
          { label: "Material Reconciliation", to: "/material-reconciliation", icon: BarChart3, roles: R.PROJ },
          { label: "Handover Checklist", to: "/handover", icon: ClipboardCheck, roles: R.PROJ },
        ],
      },
      {
        label: "Subcontractors", to: "/subcontractors", icon: HardHat, roles: R.SUBC,
        children: [
          { label: "All Work Orders", to: "/subcontractors/work-orders", icon: FileSignature, roles: R.SUBC },
          { label: "All RA Bills", to: "/subcontractors/ra-bills", icon: Receipt, roles: R.SUBC },
          { label: "Retention Liability", to: "/subcontractors/retention", icon: ShieldCheck, roles: ["super_admin","admin","accounts","project_manager"] },
          { label: "Back-Charges", to: "/subcontractors/back-charges", icon: AlertOctagon, roles: ["super_admin","admin","accounts","project_manager"] },
        ],
      },
    ],
  },
  {
    label: "Equipment",
    items: [
      {
        label: "Equipment Registry", to: "/equipment", icon: Truck, roles: R.EQUIP,
        children: [
          { label: "Fuel Logs", to: "/equipment/fuel", icon: Fuel, roles: R.EQUIP },
          { label: "Fuel Variance", to: "/equipment/fuel-variance", icon: BarChart3, roles: ["super_admin","admin","project_manager","accounts"] },
          { label: "Maintenance", to: "/equipment/maintenance", icon: Wrench, roles: ["super_admin","admin","project_manager","store_keeper"] },
          { label: "Maintenance Report", to: "/equipment/maintenance-report", icon: FileText, roles: ["super_admin","admin","project_manager","accounts","store_keeper"] },
          { label: "Breakdowns", to: "/equipment/breakdowns", icon: AlertCircle, roles: ["super_admin","admin","project_manager","store_keeper","site_engineer"] },
          { label: "Utilization", to: "/equipment/utilization", icon: Gauge, roles: ["super_admin","admin","project_manager","accounts"] },
          { label: "Equipment Transfers", to: "/equipment/transfers", icon: Truck, roles: ["super_admin","admin","project_manager","store_keeper"] },
          { label: "Rentals (Hire-In)", to: "/equipment/rentals", icon: Truck, roles: ["super_admin","admin","project_manager","store_keeper","accounts"] },
        ],
      },
    ],
  },
  {
    label: "Human Resources",
    items: [
      {
        label: "HR Overview", to: "/hrms", icon: UserCheck, roles: R.HR,
        children: [
          { label: "Employees", to: "/hrms/employees", icon: Users, roles: R.HR },
          { label: "Appraisals", to: "/hrms/appraisals", icon: Award, roles: R.HR },
        ],
      },
      {
        label: "Attendance", to: "/hrms/attendance", icon: ListTree, roles: R.HR_PM,
        children: [
          { label: "Team Attendance", to: "/hrms/team-attendance", icon: Users, roles: R.HR_PM },
          { label: "Live Map", to: "/hrms/live-map", icon: Map, roles: R.HR_PM },
          { label: "Location History", to: "/hrms/location-history", icon: MapPin, roles: R.HR_PM },
          { label: "Sites & Geofences", to: "/hrms/sites", icon: MapPin, roles: R.HR_PM },
          { label: "Shifts & Roster", to: "/hrms/shifts", icon: Clock, roles: R.HR },
        ],
      },
      {
        label: "Leave", to: "/hrms/leave", icon: CalendarDays, roles: R.HR,
        children: [
          { label: "Holidays", to: "/hrms/holidays", icon: CalendarDays, roles: R.HR },
        ],
      },
      {
        label: "Payroll", to: "/hrms/payroll", icon: Wallet, roles: R.PAYROLL,
        children: [
          { label: "Payroll Components", to: "/hrms/payroll-components", icon: ListTree, roles: R.PAYROLL },
          { label: "Approvals", to: "/hrms/payroll/approvals", icon: ShieldCheck, roles: R.PAYROLL },
          { label: "Bank Export", to: "/hrms/payroll/bank-export", icon: Banknote, roles: ["super_admin","admin","accounts"] },
          { label: "Form 16", to: "/hrms/form16", icon: FileText, roles: R.PAYROLL },
        ],
      },
      {
        label: "Talent", to: "/hrms/recruitment", icon: UserPlus, roles: R.HR,
        children: [
          { label: "Recruitment", to: "/hrms/recruitment", icon: UserPlus, roles: R.HR },
          { label: "Lifecycle", to: "/hrms/lifecycle", icon: ClipboardCheck, roles: R.HR },
          { label: "Skill Matrix", to: "/hrms/skills", icon: Award, roles: R.HR },
          { label: "Learning", to: "/hrms/learning", icon: GraduationCap, roles: R.HR },
          { label: "Assets", to: "/hrms/assets", icon: Laptop, roles: R.HR },
          { label: "Org Chart", to: "/hrms/org-chart", icon: Network, roles: R.HR_PM },
        ],
      },
      {
        label: "Employee Services", to: "/hrms/expense-claims", icon: Receipt, roles: R.HR,
        children: [
          { label: "Expense Claims", to: "/hrms/expense-claims", icon: Receipt },
          { label: "Travel Requests", to: "/hrms/travel", icon: Plane },
          { label: "Loans & Advances", to: "/hrms/loans", icon: Wallet, roles: R.PAYROLL },
          { label: "Attendance Regularization", to: "/hrms/regularization", icon: Clock },
          { label: "HR Helpdesk", to: "/hrms/helpdesk", icon: MessageSquare },
        ],
      },
      {
        label: "Compliance & Exit", to: "/hrms/statutory", icon: ShieldCheck, roles: R.PAYROLL,
        children: [
          { label: "Statutory Returns", to: "/hrms/statutory", icon: FileText, roles: R.PAYROLL },
          { label: "Full & Final", to: "/hrms/fnf", icon: FileSignature, roles: R.PAYROLL },
        ],
      },
      {
        label: "My Workspace", to: "/hrms/my-day", icon: Receipt,
        children: [
          { label: "My Day", to: "/hrms/my-day", icon: Sun },
          { label: "My Payslips", to: "/hrms/my-payslips", icon: Receipt },
          { label: "Income Tax & Salary", to: "/hrms/income-tax", icon: Calculator },
          { label: "Tax Declarations", to: "/hrms/tax-declarations", icon: FileText },
        ],
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        label: "Finance Hub", to: "/finance", icon: Receipt, roles: R.FIN,
        children: [
          { label: "Sales Invoices", to: "/finance/sales-invoices", icon: Receipt, roles: ["super_admin","admin","accounts","tender_manager"] },
          { label: "Vendor Bills", to: "/finance/bills", icon: FileText, roles: ["super_admin","admin","accounts","purchase_manager"] },
          { label: "AR / AP Aging", to: "/finance/aging", icon: Wallet, roles: R.FIN },
        ],
      },
      {
        label: "Banking", to: "/finance/bank-accounts", icon: Banknote, roles: R.FIN,
        children: [
          { label: "Bank Reconciliation", to: "/finance/bank-reconciliation", icon: Banknote, roles: R.FIN },
          { label: "Customer / Vendor Advances", to: "/finance/advances", icon: Wallet, roles: R.FIN },
        ],
      },
      {
        label: "Ledger", to: "/finance/chart-of-accounts", icon: ListTree, roles: R.FIN,
        children: [
          { label: "Journal Entries", to: "/finance/journal", icon: FileText, roles: R.FIN },
        ],
      },
      {
        label: "Tax (GST)", to: "/finance/gst-summary", icon: FileText, roles: R.FIN,
        children: [
          { label: "GST Returns", to: "/finance/gst-returns", icon: FileText, roles: R.FIN },
        ],
      },
      { label: "Tax & Withholding (TDS / TCS)", to: "/finance/tds-tcs", icon: Receipt, roles: R.FIN },
      {
        label: "Reports & Close", to: "/finance/reports", icon: BarChart3, roles: R.FIN,
        children: [
          { label: "Board Dashboard", to: "/finance/board", icon: LayoutDashboard, roles: R.FIN },
          { label: "Credit / Debit Notes", to: "/finance/credit-debit-notes", icon: Receipt, roles: R.FIN },
          { label: "Fixed Assets", to: "/finance/fixed-assets", icon: HardDrive, roles: R.FIN },
          { label: "Budget vs Actual", to: "/finance/budget-vs-actual", icon: BarChart3, roles: R.FIN },
          { label: "Project P&L", to: "/finance/project-pnl", icon: BarChart3, roles: R.FIN },
          { label: "Period Close", to: "/finance/period-close", icon: ShieldCheck, roles: R.FIN },
        ],
      },
    ],
  },
  {
    label: "CRM & Documents",
    items: [
      {
        label: "CRM", to: "/crm", icon: Building2, roles: ["super_admin","admin","tender_manager","project_manager"],
        children: [
          { label: "Leads", to: "/crm/leads", icon: UserPlus, roles: R.TENDER },
          { label: "Clients", to: "/crm/clients", icon: Users, roles: R.TENDER_PM },
          { label: "Quotations", to: "/crm/quotations", icon: FileText, roles: R.TENDER },
          { label: "Contracts", to: "/crm/contracts", icon: FileSignature, roles: R.TENDER },
          { label: "Complaints", to: "/crm/complaints", icon: AlertCircle, roles: R.TENDER_PM },
        ],
      },
      { label: "Document Management", to: "/dms", icon: FolderLock },
    ],
  },

  {
    label: "HSE & Quality",
    items: [
      { label: "HSE & Quality Dashboard", to: "/hse-quality", icon: LayoutDashboard, roles: R.HSE },
      {
        label: "HSE", to: "/hse", icon: ShieldAlert, roles: R.HSE,
        children: [
          { label: "Incidents", to: "/hse/incidents", icon: AlertCircle, roles: R.HSE },
          { label: "Toolbox Talks", to: "/hse/toolbox", icon: Megaphone, roles: R.HSE },
          { label: "Permits to Work", to: "/hse/permits", icon: FileCheck2, roles: R.QUAL },
          { label: "Induction & PPE", to: "/hse/induction", icon: HardHat, roles: R.HSE },
        ],
      },
      {
        label: "Quality", to: "/quality", icon: ListChecks, roles: R.QUAL,
        children: [
          { label: "Inspections", to: "/quality/inspections", icon: ListChecks, roles: R.QUAL },
          { label: "Checklists", to: "/quality/templates", icon: ClipboardList, roles: ["super_admin","admin","project_manager"] },
          { label: "NCRs", to: "/quality/ncrs", icon: AlertCircle, roles: R.QUAL },
        ],
      },
    ],
  },
  {
    label: "Analytics",
    items: [
      {
        label: "Work Analytics", to: "/analytics", icon: BarChart3, roles: R.ANALYTICS,
        children: [
          { label: "Cashflow Forecast", to: "/analytics/cashflow", icon: Wallet, roles: R.FIN },
          { label: "Exceptions Feed", to: "/analytics/exceptions", icon: ShieldAlert, roles: R.ANALYTICS },
          { label: "Anomalies", to: "/analytics/anomalies", icon: AlertOctagon, roles: R.ANALYTICS },
          { label: "Weekly Digest", to: "/analytics/digest", icon: Bell, roles: R.ANALYTICS },
        ],
      },
    ],
  },

  {
    label: "Administration",
    items: [
      {
        label: "Users & Roles", to: "/admin/users", icon: Users, roles: R.ADMIN,
        children: [
          { label: "Permissions", to: "/admin/permissions", icon: ShieldCheck, roles: R.ADMIN },
          { label: "Role Matrix", to: "/admin/role-matrix", icon: ShieldCheck, roles: R.ADMIN },
          { label: "Vendor Portal Users", to: "/admin/vendor-users", icon: Users, roles: ["super_admin","admin","purchase_manager"] },
          { label: "Module Status", to: "/admin/module-status", icon: Gauge, roles: R.ADMIN },
          { label: "Access & Login Debug", to: "/admin/access-debug", icon: ShieldAlert, roles: R.ADMIN },
          { label: "Company Setup Wizard", to: "/admin/setup-wizard", icon: Settings, roles: R.ADMIN },
        ],
      },
      {
        label: "Organisation", to: "/admin/companies", icon: Building, roles: R.ADMIN,
        children: [
          { label: "Branches", to: "/admin/branches", icon: Building, roles: R.ADMIN },
          { label: "Cost Centres", to: "/admin/cost-centres", icon: ListTree, roles: R.ADMIN },
        ],
      },
      {
        label: "Governance", to: "/admin/workflow-designer", icon: ShieldCheck, roles: R.ADMIN,
        children: [
          { label: "Workflow Designer", to: "/admin/workflow-designer", icon: ShieldCheck, roles: R.ADMIN },
          { label: "Workflow Queue", to: "/admin/workflows", icon: Gauge, roles: R.ADMIN },
          { label: "Audit Trail (diffs)", to: "/admin/audit-trail", icon: FileText, roles: R.ADMIN },
          { label: "Audit Log", to: "/admin/audit", icon: FileText, roles: R.ADMIN },
          { label: "Compliance Calendar", to: "/admin/compliance", icon: Bell, roles: ["super_admin","admin","accounts","hr"] },
          { label: "Security Checklist", to: "/admin/security", icon: ShieldAlert, roles: ["super_admin","admin","director"] },
        ],
      },
      {
        label: "Configuration", to: "/admin/masters", icon: Settings, roles: R.ADMIN,
        children: [
          { label: "Numbering Series", to: "/admin/number-series", icon: ListTree, roles: R.ADMIN },
          { label: "Email Templates", to: "/admin/email-templates", icon: Bell, roles: R.ADMIN },
          { label: "Integrations", to: "/admin/integrations", icon: Settings, roles: R.ADMIN },
          { label: "Branding", to: "/admin/branding", icon: Settings, roles: R.ADMIN },
          { label: "Import / Export", to: "/admin/import-export", icon: FileText, roles: R.ADMIN },
        ],
      },
    ],
  },
];
