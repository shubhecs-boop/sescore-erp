# SES Projects ERP — Complete Project Guide
_A build-ready reference of every module, page, login, function, API, and service in the project._

- **App name:** SES Projects ERP (`sescoreerp.lovable.app`)
- **Stack:** React 19 + TanStack Start (Router v1) + Vite 7 + Tailwind v4 + shadcn/ui
- **Backend:** Lovable Cloud (Supabase Postgres + Auth + Storage + Realtime)
- **Server logic:** TanStack `createServerFn` (RPC) + TanStack Server Routes (`/api/public/*`) for cron/webhooks
- **Deploy target:** Cloudflare Workers (edge) via TanStack Start Vite plugin
- **AI:** Lovable AI Gateway (`LOVABLE_API_KEY`)
- **Auth:** Supabase Auth (email + password, Google OAuth)
- **PWA:** manifest + service worker, offline DSR/field-ops queue, push notifications

---

## 1. Environment / Secrets

Configured via Lovable Cloud (never committed):

| Secret | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Data API / Auth (client + server publishable) |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin server ops only (`client.server.ts`) |
| `LOVABLE_API_KEY` | AI Gateway — chat, embeddings, image |
| `GOOGLE_MAPS_API_KEY` | Geocode / reverse-geocode / maps |
| `FIRECRAWL_API_KEY` | Tender portal scraping (`/api/public/hooks/scrape-tenders`) |
| `RESEND_API_KEY`, `RESEND_FROM` | (Reserved — Email module deferred) |
| `CRON_SECRET` | HMAC for all `/api/public/hooks/*` cron endpoints |
| `ALLOW_DEMO_SEED` | Gates one-click demo seeding |

Public env (bundled): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

---

## 2. Authentication & Roles

### 2.1 Login surfaces
| Route | Purpose |
|---|---|
| `/login` | Email/password + Google OAuth. Throttled by `checkLoginThrottle` / `recordLoginAttempt`. |
| `/login-demo` | One-click role sign-in using seeded demo accounts. |
| `/forgot-password` | Requests reset link via Supabase Auth. |
| `/reset-password` | Consumes reset token. |
| `/vendor` | Separate vendor portal layout (vendor role only). |

### 2.2 `AppRole` enum (`src/hooks/use-auth.tsx`)
`super_admin`, `admin`, `director`, `tender_manager`, `project_manager`, `purchase_manager`, `accounts`, `hr`, `store_keeper`, `site_engineer`, `employee`, `vendor`.

Roles stored in `public.user_roles` (never on profile) and checked via `public.has_role(uuid, app_role)` SECURITY DEFINER function. Per-user route overrides via `user_route_overrides`; per-role permission overrides via `role_permission_overrides` (admin-only read).

### 2.3 Demo accounts (`src/lib/demo-accounts.ts`)
| Label | Email | Role |
|---|---|---|
| Master Admin | demo.admin@sesprojects.test | admin |
| HR | demo.hr@sesprojects.test | hr |
| Finance | demo.finance@sesprojects.test | accounts |
| Project Manager | demo.pm@sesprojects.test | project_manager |
| Vendor | demo.vendor@sesprojects.test | vendor |

Provisioned by Admin → Permissions → “Seed demo accounts” (`demo-seed.functions.ts`, gated by `ALLOW_DEMO_SEED`).

### 2.4 Route guards
- `src/routes/_authenticated.tsx` — layout gate; redirects unauthenticated users to `/auth`.
- `src/lib/route-guard.ts` + `src/lib/route-access.ts` + `src/components/role-gate.tsx` — declarative role/route allowlists.
- Server functions requiring auth use `.middleware([requireSupabaseAuth])` from `src/integrations/supabase/auth-middleware.ts`; token attached client-side via `src/integrations/supabase/auth-attacher.ts` (registered in `src/start.ts`).

---

## 3. App Shell & Global UI

Located under `src/components/`:

- `app-shell.tsx` — Sidebar navigation, top bar, `PageHeader`, breadcrumbs.
- `mobile-bottom-nav.tsx` — 5-tab bottom nav for mobile.
- `command-palette.tsx` — Global ⌘K quick-jump.
- `notification-bell.tsx`, `alerts/OverdueBell.tsx` — realtime badges.
- `ai/CopilotLauncher.tsx` — Floating AI assistant using Lovable AI Gateway.
- `route-fallbacks.tsx` — `RoutePending` and `RouteError` boundaries wired in `src/router.tsx`.
- `responsive-table.tsx`, `detail-drawer.tsx`, `empty-state.tsx`, `export-menu.tsx`, `module-skeleton.tsx`, `analytics-filters.tsx`, `approval-trail.tsx`, `change-history.tsx`, `document-list.tsx`, `photo-gallery.tsx`, `google-map.tsx` — shared building blocks.

Branding (`branding_settings` table + `use-branding.tsx` hook): logo, app name, tagline, primary/accent colors, footer text — reflected in login and header.

---

## 4. Module Directory

Full list of authenticated routes lives under `src/routes/_authenticated/`. Each module below lists its pages, primary tables, key server functions, and notable buttons/services.

### 4.1 Dashboard & Analytics
| Route | Purpose |
|---|---|
| `/dashboard` | Role-aware home KPIs + shortcuts. |
| `/analytics` | Analytics hub. |
| `/analytics/cashflow` | Cashflow chart (from `cashflow_entries`, `analytics_refresh_log`). |
| `/analytics/exceptions`, `/analytics/anomalies`, `/analytics/digest` | Exception queues and daily digest. |
| `/notifications` | User notification center (`notifications`, `notification_deliveries`). |

**Server fns:** `src/lib/analytics.functions.ts` (`refreshCashflow`, `computeExceptions`, `getDigest`).  
**Cron:** `/api/public/hooks/analytics-refresh`.

---

### 4.2 CRM
`/crm`, `/crm/leads`, `/crm/clients`, `/crm/consultants`, `/crm/contracts`, `/crm/quotations`, `/crm/complaints`.

- Tables: `leads`, `clients`, `consultants`, `contracts`, `quotations`, `quotation_lines`, `complaints`, `interactions`.
- PDF: `src/lib/quotation-pdf.ts`.
- Buttons: New Lead, Convert to Client, Generate Quotation PDF, Log Interaction, Escalate Complaint.

---

### 4.3 Tenders
`/tenders`, `/tenders/new`, `/tenders/$tenderId`, `/tenders/calendar`, `/tenders/competitors`, `/tenders/emd`, `/tenders/kpi`, `/tenders/portals`, `/tenders/portals/setup`, `/tenders/scrape-history`.

- Tabs (see `src/components/tenders/*`): Assistant, BidPack, Competitors, Eligibility, Submission, Workflow.
- Tables: `tenders`, `tender_documents`, `tender_milestones`, `tender_eligibility_items`, `tender_competitors`, `tender_emd_bg`, `tender_queries`, `tender_pre_bid_meetings`, `tender_oem_compliance`, `tender_portals`, `tender_portal_credentials`, `tender_scrape_jobs`, `tender_scrape_settings`, `tender_bid_workflow_steps`, `competitor_intel`.
- Services: **Firecrawl** REST (`https://api.firecrawl.dev/v1/scrape` and `/search`) via `src/lib/tenders.functions.ts` (`scrapeWithFirecrawl`, `searchWithFirecrawl`).
- Cron: `/api/public/hooks/scrape-tenders`.
- Buttons: Scrape Portal Now, Save Portal Credentials, Generate Bid-Pack ZIP, AI Eligibility Check, Add Competitor, Record EMD/BG, Advance Workflow.

---

### 4.4 Projects
`/projects`, `/projects/$projectId` (tabs: Cockpit, DSR, EVM, Milestones, Gallery, RA-Bills, SC-Bills, Retention, Back-Charges, Schedule-Import, Work-Orders).

- Tables: `projects`, `project_budgets`, `project_milestones`, `project_evm_snapshots`, `project_schedule_imports`, `project_handover`, `daily_site_reports`, `dpr_entries`, `ra_bills`, `ra_bill_lines`, `sc_ra_bills`, `sc_ra_bill_lines`, `sc_back_charges`, `sc_retention_releases`, `work_orders`, `work_order_lines`.
- Utilities: `src/lib/xer-parser.ts` (Primavera XER import), `src/lib/ra-bill-pdf.ts`, `src/lib/depreciation.ts`.
- Offline DSR: `src/lib/offline-dsr.ts`, `src/lib/dsr-sync.ts`, `src/lib/dsr-cache.ts`, `use-background-sync.ts`. Route `/dsr/offline`.
- Buttons: New DSR, Import XER Schedule, Generate RA-Bill, Approve RA-Bill, Release Retention, Add Snag, Handover Checklist.

`/handover` — dedicated project handover checklist page.

---

### 4.5 BOQ & Drawings
`/boq`, `/bbs`, `/drawings`, `/snags`.

- Tables: `boqs`, `boq_versions`, `boq_items`, `boq_comparisons`, `bbs_entries`, `drawing_register`, `drawing_revisions`, `snags`, `snag_items`.
- Buttons: Upload BOQ Excel, Compare Versions, New Drawing Revision, Mark Snag Resolved.

---

### 4.6 Procurement
`/procurement`, `/procurement/indents`, `/procurement/indents/$indentId`, `/procurement/rfqs`, `/procurement/rfqs/$rfqId`, `/procurement/po`, `/procurement/po/$poId`, `/procurement/grn`, `/procurement/grn/$grnId`, `/procurement/invoice/$invoiceId`, `/procurement/rate-contracts`, `/procurement/aging`, `/procurement/variance-approvals`.

- Tables: `purchase_indents`, `purchase_indent_lines`, `rfqs`, `rfq_lines`, `rfq_responses`, `purchase_orders`, `purchase_order_lines`, `grns`, `grn_lines`, `vendor_invoices`, `invoice_receipts`, `rate_contracts`, `rate_contract_items`, `procurement_approvals`, `item_rate_history`.
- Server fns: `src/lib/procurement.functions.ts`, `src/lib/approvals/variance.ts`.
- Components: `VarianceApprovalCard`, `VarianceDecisionDialog`.
- Buttons: Convert Indent → RFQ, Send RFQ to Vendors, Compare Quotes, Award PO, Post GRN, Match 3-Way Invoice, Approve Variance, Renew Rate Contract.

---

### 4.7 Inventory
`/inventory`, `/inventory/items`, `/inventory/items/$itemId`, `/inventory/warehouses`, `/inventory/stock-count`, `/inventory/movements`, `/inventory/transfers`, `/inventory/batches`, `/inventory/serials`, `/inventory/reorder`, `/inventory/valuation`, `/inventory/stores-indents`.

- Tables: `inventory_items`, `item_master`, `inventory_stock`, `inventory_batches`, `item_serials`, `warehouses`, `stock_movements`, `stock_counts`, `stock_count_lines`, `stores_indents`, `stores_indent_items`, `material_consumption`, `uom_master`.
- Server fns: `src/lib/inventory.functions.ts` (issue, transfer, valuation).
- Buttons: Issue Material, Transfer Between Stores, Start Stock Count, Post Valuation, Set Reorder Level.

`/material-reconciliation` — consumption vs. issue reconciliation (`material_reconciliation`).

---

### 4.8 Vendors & Subcontractors
`/vendors`, `/vendors/scorecard`, `/subcontractors`, `/subcontractors/work-orders`, `/subcontractors/ra-bills`, `/subcontractors/retention`, `/subcontractors/back-charges`, `/subcontractors/$id`, `/subcontractors/$id/dashboard`, `/admin/vendor-users`.

- Tables: `vendors`, `vendor_kyc_docs`, `vendor_oem_auth`, `vendor_scorecards`, `vendor_users`, `oems`.
- Server fns: `src/lib/vendor-users.functions.ts`.
- Vendor portal (separate layout): `/vendor`, `/vendor/pos`, `/vendor/rfqs`, `/vendor/invoices`, `/vendor/payments`.
- Buttons: Invite Vendor User, Upload KYC, Score Vendor, Suspend Vendor.

---

### 4.9 Finance & Accounting
`/finance` hub + `/finance/board`, `/finance/bills`, `/finance/sales-invoices`, `/finance/chart-of-accounts`, `/finance/journal`, `/finance/bank-accounts`, `/finance/bank-reconciliation`, `/finance/aging`, `/finance/advances`, `/finance/credit-debit-notes`, `/finance/fixed-assets`, `/finance/gst-returns`, `/finance/gst-summary`, `/finance/tds-tcs`, `/finance/period-close`, `/finance/project-pnl`, `/finance/budget-vs-actual`, `/finance/reports`.

- Tables: `bank_accounts`, `bank_statement_lines`, `bank_reconciliation_matches`, `bill_payments`, `chart_of_accounts`, `journal_entries`, `journal_lines`, `party_advances`, `credit_debit_notes`, `fixed_assets`, `fixed_asset_depreciation`, `gst_invoices`, `gst_invoice_lines`, `hsn_sac_codes`, `tax_codes`, `tds_entries`, `invoices`, `invoice_terms_templates`, `accounting_periods`, `statutory_returns`, `cost_centres`.
- Server fns: `gl.functions.ts` (posting), `einvoice.functions.ts` (IRN/E-invoice), `reports.functions.ts`.
- Utilities: `invoice-pdf.ts`, `num-to-words.ts`, `gstin.ts`, `format.ts`, `exporters/registers.ts`, `exporters/aging-export.ts`.
- Cron: `/api/public/hooks/scan-overdue-invoices`.
- Buttons: Post Bill, Approve for Payment, Generate E-Invoice IRN, Reconcile Bank Line, Close Period, Depreciate Assets, Export GST Return, Export Aging.

---

### 4.10 HRMS & Payroll
Hub `/hrms` + Employees, Attendance, Leave, Payroll (approvals, bank export), Recruitment, Appraisals, Assets, Expense Claims, FnF, Form 16, Helpdesk, Holidays, Income Tax, Learning, Lifecycle, Live Map, Loans, My Day, My Payslips, Org Chart, Payroll Components, Punch, Regularization, Shifts, Sites, Skills, Statutory, Tax Declarations, Team Attendance, Travel.

- Tables: `employees`, `profiles`, `employee_shifts`, `employee_skills`, `employee_loans`, `employee_locations`, `attendance`, `attendance_regularization`, `leave_requests`, `leave_balances`, `shifts`, `sites`, `company_holidays`, `payroll_runs`, `payroll_components`, `payroll_approvals`, `payroll_sla_settings`, `payslips`, `fnf_settlements`, `expense_claims`, `hr_tickets`, `assets`, `asset_assignments`, `learning_courses`, `learning_enrollments`, `lifecycle_templates`, `lifecycle_checklists`, `lifecycle_tasks`, `recruitment_jobs`, `recruitment_candidates`, `recruitment_applications`, `recruitment_interviews`, `travel_requests`, `tax_declarations`, `ppe_issuance`, `safety_inductions`, `appraisals`, `skills`.
- Server fns: `payroll.functions.ts`, `payroll-approval.functions.ts`, `payroll-sla.functions.ts`, `bank-export.functions.ts`, `leave.functions.ts`, `form16.functions.ts`, `admin-users.functions.ts`, `maps.functions.ts` (geocode, auth-required), `income-tax.ts`, `payslip-pdf.ts`.
- Cron: `/api/public/hooks/payroll-sla-check`.
- Buttons: Punch In/Out, Apply Leave, Approve Leave, Run Payroll, Approve Payroll, Generate Bank NEFT File, Issue Form 16, Post FnF, Create Loan EMI, Assign Asset, Import Attendance CSV.

---

### 4.11 Equipment & Fleet
`/equipment`, `/equipment/$equipmentId`, `/equipment/$equipmentId/costing`, `/equipment/breakdowns`, `/equipment/fuel`, `/equipment/fuel-variance`, `/equipment/maintenance`, `/equipment/maintenance-report`, `/equipment/rentals`, `/equipment/transfers`, `/equipment/utilization`.

- Tables: `equipment`, `equipment_assignments`, `equipment_breakdowns`, `equipment_fuel_logs`, `equipment_maintenance`, `equipment_rentals`, `equipment_shift_logs`, `equipment_transfers`, `equipment_transfer_audit`, `equipment_cost_rates`.
- Buttons: Log Fuel, Log Breakdown, Schedule Maintenance, Transfer to Site, Compute Utilization, Post Rental Invoice.

---

### 4.12 Field Ops
`/field`, `/field/rfis`, `/dsr/offline`.

- Tables: `daily_site_reports`, `dpr_entries`, `rfis`, `employee_locations`.
- Utilities: `field-ops-queue.ts`, `field-ops-sync.ts`, `geo.ts`, `alerts/overdue.ts`.
- Realtime hook: `use-live-pings.ts`; PWA offline queue via IndexedDB.

---

### 4.13 Quality & HSE
`/quality`, `/quality/inspections`, `/quality/ncrs`, `/quality/templates`, `/hse`, `/hse-quality`, `/hse/incidents`, `/hse/induction`, `/hse/permits`, `/hse/toolbox`.

- Tables: `qa_inspections`, `qa_ncrs`, `qa_ncr_audit`, `qa_checklist_templates`, `hse_incidents`, `hse_incident_actions`, `hse_permits`, `hse_toolbox_talks`, `ppe_issuance`, `safety_inductions`.
- Buttons: New Inspection, Raise NCR, Close NCR with CAPA, Log Incident, Issue Work Permit, Toolbox Talk Attendance.

---

### 4.14 DMS, Chat, Notifications
`/dms`, `/chat`, `/chat/$conversationId`, `/chat/admin`, `/notifications`, `/profile`.

- Tables: `documents`, `doc_versions`, `document_signatures`, `document_ocr`, `document_retention`, `chat_conversations`, `chat_members`, `chat_messages`, `notifications`, `notification_queue`, `notification_deliveries`, `notification_preferences`, `user_devices`.
- Server fns: `dms.functions.ts` (upload, sign, retention).
- Components: `dms/signature-pad-dialog.tsx`, `dms/bulk-sign-dialog.tsx`, `dms/retention-dialog.tsx`, `chat/ChatThread.tsx`, `chat/NewChatDialog.tsx`, `chat/VoicePlayer.tsx`, `chat/ImageMessage.tsx`, `chat/GroupMembersSheet.tsx`.
- Push: Web Push API via `use-push-notifications.ts`.
- Cron: `/api/public/hooks/notification-drain`, `/api/public/hooks/document-retention-alerts`.

---

### 4.15 Approvals & Workflows
- Tables: `approval_workflows`, `approval_requests`, `approval_steps`, `approval_actions`, `workflow_definitions`, `workflow_instances`, `workflow_steps`, `escalation_rules`.
- Server fns: `approvals.functions.ts`, `workflow.functions.ts`.
- Admin routes: `/admin/workflows`, `/admin/workflow-designer`.
- Cron: `/api/public/hooks/workflow-escalate`.

---

### 4.16 Admin
`/admin/audit`, `/admin/audit-trail`, `/admin/branches`, `/admin/branding`, `/admin/companies`, `/admin/compliance`, `/admin/cost-centres`, `/admin/email-templates`, `/admin/import-export`, `/admin/integrations`, `/admin/masters`, `/admin/module-status`, `/admin/number-series`, `/admin/permissions`, `/admin/role-matrix`, `/admin/security`, `/admin/users`, `/admin/user-access/$userId`, `/admin/vendor-users`, `/admin/workflow-designer`, `/admin/workflows`, `/admin/reports`.

- Tables: `companies`, `branches`, `cost_centres`, `branding_settings`, `email_template_overrides`, `integration_settings`, `number_series`, `role_permission_overrides`, `user_route_overrides`, `user_roles`, `user_sessions`, `audit_log`, `activity_log`, `record_change_log`, `login_attempts`, `rate_limits`, `security_findings`, `security_finding_events`, `compliance_events`, `app_config`, `location_master`, `labour_rates`, `report_definitions`, `report_runs`, `report_schedules`, `ai_prompts`.
- Buttons: Create Company, Add Branch, Import Master (CSV), Generate Number Series, Publish Workflow, Reset Rate Limit, Rotate Session.

---

## 5. Server Functions (client-safe `.functions.ts` modules)

All authenticated fns use `.middleware([requireSupabaseAuth])`. Anonymous callers get 401.

| File | Representative exports |
|---|---|
| `admin-users.functions.ts` | createUser, inviteUser, deactivateUser, resetPassword |
| `ai-copilot.functions.ts` | askCopilot, streamCopilot (Lovable AI) |
| `analytics.functions.ts` | refreshCashflow, listExceptions, dailyDigest |
| `approvals.functions.ts` | submitForApproval, approve, reject, listPending |
| `auth-throttle.functions.ts` | checkLoginThrottle, recordLoginAttempt |
| `bank-export.functions.ts` | buildBankFile (NEFT/RTGS/IMPS), signOff |
| `demo-seed.functions.ts` | seedDemoAccounts (gated by ALLOW_DEMO_SEED) |
| `dms.functions.ts` | uploadDocument, signDocument, applyRetention |
| `einvoice.functions.ts` | generateIRN, cancelIRN, generateEwaybill |
| `form16.functions.ts` | generateForm16, emailForm16 |
| `gl.functions.ts` | postJournal, reversalEntry, closePeriod |
| `inventory.functions.ts` | issueMaterial, transferStock, valuation |
| `leave.functions.ts` | applyLeave, approveLeave, recomputeBalance |
| `maps.functions.ts` | geocodeAddress, reverseGeocode (auth-required) |
| `payroll.functions.ts` | runPayroll, computeSalary, emitPayslip |
| `payroll-approval.functions.ts` | approvePayrollRun, rejectPayrollRun |
| `payroll-sla.functions.ts` | checkPayrollSLA |
| `procurement.functions.ts` | convertIndentToRFQ, awardPO, threeWayMatch |
| `reports.functions.ts` | buildReport, scheduleReport, runReport |
| `tenders.functions.ts` | scrapeWithFirecrawl, searchWithFirecrawl, firecrawlMarkdown |
| `vendor-users.functions.ts` | inviteVendorUser, revokeVendorUser |
| `workflow.functions.ts` | startWorkflow, advanceStep, escalate |

---

## 6. Public API endpoints (`src/routes/api/public/hooks/*`)

All verify HMAC using `CRON_SECRET` (`src/lib/cron-auth.ts`). Configured in external scheduler (pg_cron / Cloudflare Cron):

| Route | Purpose |
|---|---|
| `POST /api/public/hooks/analytics-refresh` | Recompute cashflow / KPIs |
| `POST /api/public/hooks/document-retention-alerts` | Notify docs due for archival |
| `POST /api/public/hooks/notification-drain` | Flush queued notifications → push/email |
| `POST /api/public/hooks/payroll-sla-check` | Escalate payroll SLA breaches |
| `POST /api/public/hooks/reports-run` | Execute scheduled reports |
| `POST /api/public/hooks/scan-overdue-invoices` | Mark & alert overdue AR/AP |
| `POST /api/public/hooks/scrape-tenders` | Firecrawl scrape of configured portals |
| `POST /api/public/hooks/workflow-escalate` | Escalate stuck workflow steps |

---

## 7. External Services / APIs

| Service | Where |
|---|---|
| Supabase Auth, Postgres, Storage, Realtime | `src/integrations/supabase/*` |
| Lovable AI Gateway | `ai-copilot.functions.ts`, `CopilotLauncher` |
| Google Maps Geocoding | `maps.functions.ts`, `google-map.tsx` |
| Firecrawl (`api.firecrawl.dev/v1/scrape`, `/search`) | `tenders.functions.ts` |
| Web Push (VAPID) | `use-push-notifications.ts` |
| IndexedDB (offline queue) | `offline-dsr.ts`, `field-ops-queue.ts` |
| Resend (planned) | Email module — deferred |

---

## 8. Database (public schema — 192 tables)

Grouped highlights (full list in `pg_tables`):

- **Auth/People:** profiles, user_roles, user_route_overrides, user_sessions, user_devices, role_permission_overrides, login_attempts, rate_limits, vendor_users.
- **Master data:** companies, branches, cost_centres, currencies, tax_codes, hsn_sac_codes, uom_master, item_master, location_master, labour_rates, number_series, oems, skills.
- **Sales/CRM:** leads, clients, consultants, contracts, quotations, quotation_lines, complaints, interactions.
- **Tenders:** tenders, tender_documents, tender_milestones, tender_eligibility_items, tender_competitors, tender_emd_bg, tender_queries, tender_pre_bid_meetings, tender_oem_compliance, tender_portals, tender_portal_credentials, tender_scrape_jobs, tender_scrape_settings, tender_bid_workflow_steps, competitor_intel.
- **Projects:** projects, project_budgets, project_milestones, project_evm_snapshots, project_schedule_imports, project_handover, daily_site_reports, dpr_entries, boqs, boq_versions, boq_items, boq_comparisons, bbs_entries, drawing_register, drawing_revisions, snags, snag_items, rfis, cost_sheets.
- **Procurement:** purchase_indents / _lines, rfqs / _lines / _responses, purchase_orders / _lines, grns / _lines, rate_contracts / _items, procurement_approvals, item_rate_history, vendor_invoices, invoice_receipts.
- **Inventory:** inventory_items, inventory_stock, inventory_batches, item_serials, warehouses, stock_movements, stock_counts / _lines, stores_indents / _items, material_consumption, material_reconciliation.
- **Sub-contractors:** work_orders / _lines, sc_ra_bills / _lines, sc_back_charges, sc_retention_releases.
- **Finance:** chart_of_accounts, journal_entries, journal_lines, bank_accounts, bank_statement_lines, bank_reconciliation_matches, bill_payments, party_advances, credit_debit_notes, fixed_assets, fixed_asset_depreciation, gst_invoices / _lines, tds_entries, invoices, invoice_terms_templates, accounting_periods, statutory_returns, cashflow_entries.
- **HR/Payroll:** employees, employee_shifts, employee_skills, employee_loans, employee_locations, attendance, attendance_regularization, leave_requests, leave_balances, shifts, sites, company_holidays, payroll_runs / _components / _approvals / _sla_settings, payslips, fnf_settlements, expense_claims, hr_tickets, assets, asset_assignments, learning_courses / _enrollments, lifecycle_templates / _checklists / _tasks, recruitment_jobs / _candidates / _applications / _interviews, travel_requests, tax_declarations, appraisals.
- **Equipment:** equipment, equipment_assignments, equipment_breakdowns, equipment_fuel_logs, equipment_maintenance, equipment_rentals, equipment_shift_logs, equipment_transfers, equipment_transfer_audit, equipment_cost_rates.
- **HSE / Quality:** qa_inspections, qa_ncrs, qa_ncr_audit, qa_checklist_templates, hse_incidents, hse_incident_actions, hse_permits, hse_toolbox_talks, ppe_issuance, safety_inductions.
- **DMS / Chat / Notifications:** documents, doc_versions, document_signatures, document_ocr, document_retention, chat_conversations, chat_members, chat_messages, notifications, notification_queue, notification_deliveries, notification_preferences.
- **Workflows / Approvals:** approval_workflows, approval_requests, approval_steps, approval_actions, workflow_definitions, workflow_instances, workflow_steps, escalation_rules.
- **AI / Analytics / Audit:** ai_conversations, ai_messages, ai_prompts, ai_logs, ai_feedback, ai_suggestions, analytics_alerts, analytics_refresh_log, report_definitions, report_runs, report_schedules, audit_log, activity_log, record_change_log, security_findings, security_finding_events, compliance_events, integration_settings, email_template_overrides, branding_settings, app_config.

RLS: enabled on every public table. Sensitive tables (bank_accounts, employees, clients) are company-scoped via `current_company_id()` + `has_role()`. Storage: `documents` bucket read is scoped to matching `public.documents` company_id; `chat-media` allows owner update/delete.

---

## 9. Frontend Utilities & Hooks

- `hooks/use-auth.tsx` — session, profile, roles, overrides.
- `hooks/use-branding.tsx` — dynamic theme/logo.
- `hooks/use-mobile.tsx` — breakpoint detection.
- `hooks/use-signed-url.ts` — Supabase Storage signed URLs.
- `hooks/use-voice-recorder.ts` — chat voice notes.
- `hooks/use-live-pings.ts` — realtime GPS pings.
- `hooks/use-push-notifications.ts` — Web Push subscription.
- `hooks/use-background-sync.ts` — PWA background sync for DSR/field queue.
- `lib/module-registry.ts`, `lib/nav-config.ts`, `lib/rbac-matrix.ts`, `lib/rbac-server.ts` — module and RBAC config.
- `lib/error-capture.ts`, `lib/error-page.ts` — client error handling.
- `lib/pwa-register.ts` — SW registration.

---

## 10. Build / Runtime notes

- Router bootstrap: `src/router.tsx` → `routeTree.gen.ts` (auto).
- Root layout: `src/routes/__root.tsx`.
- Auth attach middleware in `src/start.ts`.
- SSR/Workers-safe: no `child_process`, `sharp`, or Node-only libs in server fns.
- PWA manifest: `public/manifest.webmanifest`.
- Tailwind v4 config lives in `src/styles.css` (`@theme` tokens).
- Stable URLs: `project--0d68d65b-2769-4d5a-be73-c89bf5b55417.lovable.app` (prod), `-dev.lovable.app` (preview).

---

_End of guide. Deferred: Lovable Emails setup (Resend domain + templates) — to be wired via `email-templates/*` + `RESEND_*` secrets when re-enabled._
