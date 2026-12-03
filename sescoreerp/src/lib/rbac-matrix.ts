import type { AppRole } from "@/hooks/use-auth";

/**
 * Role required to *open* a route. Empty list = any signed-in user.
 * Matching is longest-prefix in route-guard.ts, so listing the module root
 * (e.g. "/finance") gates every "/finance/*" sub-page unless an override
 * with a more specific prefix exists below.
 *
 * `super_admin` and `admin` are ALWAYS allowed (see ALWAYS_ALLOW in route-guard).
 */
// Kept for reference / future use — listing the full set of internal roles.
// Currently most ESS routes use [] (any signed-in user) instead.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _ALL_INTERNAL: AppRole[] = [
  "director","tender_manager","project_manager","purchase_manager",
  "accounts","hr","store_keeper","site_engineer","employee",
];

export const ROUTE_ROLES = {
  // ---- Universal ESS pages (every signed-in internal user; vendor blocked at layout) ----
  // Empty array = any signed-in user (route-guard returns early when required.length === 0)
  "/dashboard": [],
  "/notifications": [],
  "/chat": [],
  "/profile": [],
  "/dms": [],

  // ---- Tenders & BOQ ----
  "/tenders": ["tender_manager"],
  "/tenders/portals": ["tender_manager"],
  "/tenders/portals/setup": ["tender_manager"],
  "/tenders/scrape-history": ["tender_manager"],
  "/tenders/workflow-templates": ["tender_manager", "director"],
  "/boq": ["tender_manager", "project_manager"],
  "/announcements": [],

  // ---- CRM ----
  "/crm": ["tender_manager", "project_manager"],
  "/crm/quotations": ["tender_manager"],
  "/crm/contracts": ["tender_manager"],
  "/crm/leads": ["tender_manager"],
  "/crm/clients": ["tender_manager", "project_manager"],
  "/crm/complaints": ["tender_manager", "project_manager"],

  // ---- Procurement ----
  "/procurement": ["purchase_manager", "accounts", "store_keeper", "project_manager"],
  "/procurement/indents": ["purchase_manager", "store_keeper", "site_engineer", "project_manager"],
  "/procurement/rfqs": ["purchase_manager"],
  "/procurement/po": ["purchase_manager", "accounts"],
  "/procurement/grn": ["purchase_manager", "store_keeper"],
  "/procurement/invoice": ["purchase_manager", "accounts"],
  "/procurement/aging": ["accounts", "purchase_manager"],
  "/procurement/variance-approvals": ["accounts", "purchase_manager"],
  "/vendors": ["purchase_manager", "accounts"],
  "/vendors/scorecard": ["purchase_manager", "accounts"],
  "/procurement/rate-contracts": ["purchase_manager", "accounts"],

  // ---- Inventory ----
  "/inventory": ["store_keeper", "purchase_manager", "project_manager"],
  "/inventory/items": ["store_keeper", "purchase_manager", "project_manager"],
  "/inventory/warehouses": ["store_keeper", "purchase_manager"],
  "/inventory/transfers": ["store_keeper", "purchase_manager"],
  "/inventory/movements": ["store_keeper", "purchase_manager", "project_manager"],
  "/inventory/reorder": ["store_keeper", "purchase_manager"],
  "/inventory/serials": ["store_keeper", "purchase_manager"],
  "/inventory/stores-indents": ["store_keeper", "purchase_manager", "project_manager", "site_engineer"],
  "/inventory/stock-count": ["store_keeper", "purchase_manager"],
  "/inventory/valuation": ["store_keeper", "purchase_manager", "accounts"],
  "/inventory/batches": ["store_keeper", "purchase_manager"],

  // ---- Projects & Subcontractors ----
  "/projects": ["director", "project_manager", "accounts", "site_engineer"],
  "/subcontractors": ["project_manager", "accounts"],
  "/snags": ["project_manager", "site_engineer"],
  "/drawings": ["project_manager", "site_engineer", "tender_manager"],
  "/design-flow": ["director", "tender_manager", "project_manager", "site_engineer"],
  "/bbs": ["project_manager", "site_engineer"],
  "/material-reconciliation": ["project_manager", "accounts", "site_engineer"],
  "/handover": ["project_manager", "accounts"],
  "/work-orders": ["project_manager", "accounts", "purchase_manager"],

  // ---- Field & Site (also ESS — see below) ----


  // ---- Equipment ----
  "/equipment": ["project_manager", "store_keeper", "site_engineer", "accounts"],
  "/equipment/fuel": ["project_manager", "store_keeper", "site_engineer", "accounts"],
  "/equipment/fuel-variance": ["project_manager", "accounts"],
  "/equipment/maintenance": ["project_manager", "store_keeper"],
  "/equipment/maintenance-report": ["project_manager", "accounts", "store_keeper"],
  "/equipment/breakdowns": ["project_manager", "store_keeper", "site_engineer"],
  "/equipment/utilization": ["project_manager", "accounts"],
  "/equipment/transfers": ["project_manager", "store_keeper"],
  "/equipment/rentals": ["project_manager", "store_keeper", "accounts"],

  // ---- HSE & Quality ----
  "/hse-quality": ["project_manager", "site_engineer", "hr"],
  "/hse": ["project_manager", "site_engineer", "hr"],
  "/hse/incidents": ["project_manager", "site_engineer", "hr"],
  "/hse/toolbox": ["project_manager", "site_engineer", "hr"],
  "/hse/permits": ["project_manager", "site_engineer"],
  "/quality": ["project_manager", "site_engineer"],
  "/quality/inspections": ["project_manager", "site_engineer"],
  "/quality/templates": ["project_manager"],
  "/quality/ncrs": ["project_manager", "site_engineer"],

  // ---- HR (admin/manager views) ----
  "/hrms": ["hr"],
  "/hrms/employees": ["hr"],
  "/hrms/appraisals": ["hr"],
  "/hrms/team-attendance": ["hr", "project_manager"],
  "/hrms/live-map": ["hr", "project_manager"],
  "/hrms/location-history": ["hr", "project_manager"],
  "/hrms/sites": ["hr", "project_manager"],
  "/hrms/shifts": ["hr"],
  "/hrms/leave/report": ["hr"],
  "/hrms/holidays": ["hr"],
  "/hrms/recruitment": ["hr"],
  "/hrms/lifecycle": ["hr"],
  "/hrms/skills": ["hr"],
  "/hrms/learning": ["hr"],
  "/hrms/assets": ["hr"],
  "/hrms/org-chart": ["hr", "project_manager"],
  "/hrms/payroll": ["hr", "accounts"],
  "/hrms/payroll/approvals": ["hr", "accounts"],
  "/hrms/payroll/bank-export": ["accounts"],
  "/hrms/payroll-components": ["hr", "accounts"],
  "/hrms/form16": ["hr", "accounts"],
  "/hrms/fnf": ["hr", "accounts"],
  "/hrms/statutory": ["hr", "accounts"],

  // ---- ESS / Self-service (every signed-in user) ----
  "/hrms/attendance": [],
  "/hrms/leave": [],
  "/hrms/my-day": [],
  "/hrms/my-payslips": [],
  "/hrms/income-tax": [],
  "/hrms/tax-declarations": [],
  "/hrms/punch": [],
  "/hrms/expense-claims": [],
  "/hrms/travel": [],
  "/hrms/loans": [],
  "/hrms/regularization": [],
  "/hrms/helpdesk": [],
  "/hse/induction": [],
  "/field/rfis": [],


  // ---- Finance ----
  "/finance": ["accounts"],
  "/finance/sales-invoices": ["accounts", "tender_manager"],
  "/finance/bills": ["accounts", "purchase_manager"],
  "/finance/aging": ["accounts"],
  "/finance/bank-accounts": ["accounts"],
  "/finance/bank-reconciliation": ["accounts"],
  "/finance/chart-of-accounts": ["accounts"],
  "/finance/journal": ["accounts"],
  "/finance/gst-summary": ["accounts"],
  "/finance/gst-returns": ["accounts"],
  "/finance/board": ["accounts"],
  "/finance/reports": ["accounts"],
  "/finance/credit-debit-notes": ["accounts"],
  "/finance/fixed-assets": ["accounts"],
  "/finance/tds-tcs": ["accounts"],
  "/finance/advances": ["accounts"],
  "/finance/budget-vs-actual": ["accounts", "project_manager"],
  "/finance/project-pnl": ["accounts", "project_manager"],
  "/finance/period-close": ["accounts"],

  // ---- Analytics ----
  "/analytics": ["accounts", "project_manager"],
  "/analytics/cashflow": ["accounts"],
  "/analytics/exceptions": ["accounts", "project_manager"],
  "/analytics/anomalies": ["accounts", "project_manager"],
  "/analytics/digest": ["accounts", "project_manager"],

  // ---- Admin ----
  "/admin/users": [],
  "/admin/user-access": [],
  "/admin/permissions": [],
  "/admin/role-matrix": [],
  "/admin/module-status": [],
  "/admin/access-debug": [],
  "/admin/workflow-designer": [],
  "/admin/audit-trail": [],
  "/admin/compliance": ["accounts", "hr"],
  "/admin/audit": [],
  "/admin/workflows": [],
  "/admin/reports": ["accounts", "hr", "purchase_manager", "project_manager"],
  "/admin/vendor-users": ["purchase_manager"],
  "/admin/companies": [],
  "/admin/branches": [],
  "/admin/cost-centres": [],
  "/admin/number-series": [],
  "/admin/masters": [],
  "/admin/email-templates": [],
  "/admin/integrations": [],
  "/admin/branding": [],
  "/admin/import-export": [],
  "/admin/security": ["director"],
} as const satisfies Record<string, AppRole[]>;

export type GatedRoute = keyof typeof ROUTE_ROLES;

/** Role required to perform a sensitive *action* (mutations / approvals / exports). */
export const ACTION_ROLES = {
  // Procurement
  "indent.create": ["super_admin", "admin", "purchase_manager", "store_keeper", "site_engineer", "project_manager"],
  "indent.approve": ["super_admin", "admin", "purchase_manager"],
  "rfq.create": ["super_admin", "admin", "purchase_manager"],
  "po.create": ["super_admin", "admin", "purchase_manager", "accounts"],
  "po.approve": ["super_admin", "admin", "accounts"],
  "grn.create": ["super_admin", "admin", "store_keeper", "purchase_manager"],
  "variance.decide": ["super_admin", "admin", "accounts"],
  // HR
  "payroll.run": ["super_admin", "admin", "hr", "accounts"],
  "payroll.approve": ["super_admin", "admin", "accounts"],
  "payroll.export": ["super_admin", "admin", "accounts"],
  "form16.generate": ["super_admin", "admin", "hr", "accounts"],
  "employee.write": ["super_admin", "admin", "hr"],
  "leave.approve": ["super_admin", "admin", "hr", "project_manager"],
  // Tenders
  "tender.write": ["super_admin", "admin", "tender_manager"],
  "tender.portals.write": ["super_admin", "admin", "tender_manager"],
  // CRM / Vendors / Inventory / Projects
  "vendor.write": ["super_admin", "admin", "purchase_manager", "accounts"],
  "client.write": ["super_admin", "admin", "tender_manager", "project_manager"],
  "lead.convert": ["super_admin", "admin", "tender_manager"],
  "stock.transfer": ["super_admin", "admin", "store_keeper", "purchase_manager"],
  "warehouse.write": ["super_admin", "admin", "store_keeper", "purchase_manager"],
  "item.write": ["super_admin", "admin", "store_keeper", "purchase_manager"],
  "project.write": ["super_admin", "admin", "project_manager"],
  "design.write": ["super_admin", "admin", "director", "tender_manager", "project_manager", "site_engineer"],
  "dms.write": ["super_admin", "admin", "hr", "accounts", "project_manager", "tender_manager"],
  // HSE & Quality
  "hse.write": ["super_admin", "admin", "project_manager", "site_engineer", "hr"],
  "ptw.issue": ["super_admin", "admin", "project_manager", "site_engineer"],
  "qa.template.write": ["super_admin", "admin", "project_manager"],
  "qa.inspection.write": ["super_admin", "admin", "project_manager", "site_engineer"],
  "ncr.write": ["super_admin", "admin", "project_manager", "site_engineer"],
  // CRM approvals
  "quote.submit":    ["super_admin", "admin", "tender_manager"],
  "quote.review":    ["super_admin", "admin", "tender_manager"],
  "quote.approve":   ["super_admin", "admin"],
  "contract.submit": ["super_admin", "admin", "tender_manager"],
  "contract.review": ["super_admin", "admin"],
  "contract.approve":["super_admin", "admin"],
  "contract.sign":   ["super_admin", "admin"],
  // Admin
  "user.manage": ["super_admin", "admin"],
} as const satisfies Record<string, AppRole[]>;

export type GatedAction = keyof typeof ACTION_ROLES;

export function rolesForRoute(route: GatedRoute): readonly AppRole[] {
  return ROUTE_ROLES[route];
}
export function rolesForAction(action: GatedAction): readonly AppRole[] {
  return ACTION_ROLES[action];
}
