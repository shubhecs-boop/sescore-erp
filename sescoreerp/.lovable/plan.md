# Tender Management — End-to-End Upgrade Plan

The tender module already has 11 screens, 15+ tables, AI/scraping/portals, and 6 detail tabs. Rather than rewrite, this plan **fills the real gaps** and ships in reviewable phases.

A note on Superworks: it is an **HRMS/payroll/attendance** product. Your ERP already has HRMS, payroll, attendance, leave, expenses, PMS, recruitment, assets, and a portal. A one-to-one parity sweep would only add duplicates. I've cherry-picked the few items you don't yet have and put them at the end as **Phase 5 (optional)** so you can approve/skip.

---

## Phase 1 — Screen audit & polish (1 pass, all tender screens)

Goal: every tender screen has proper empty / loading / error states, mobile layout, and consistent header/toolbar.

- Standardize page header (title, breadcrumb, primary action, filters) across list, calendar, KPI, EMD, competitors, portals, scrape-history.
- Add skeleton loaders + empty-state illustrations + retry error blocks.
- Mobile: convert wide tables to card lists < 768px; sticky filters; off-canvas filter drawer.
- Detail page (`tenders.$tenderId`): sticky tab bar, status chip, quick actions (assign, change stage, log query), right-side meta panel.
- Wire missing sort/filter/search on list and EMD tracker.

## Phase 2 — Bid workflow: templates + stage-gate approvals + SLA

New tables:

```text
tender_workflow_templates(id, name, tender_type, is_default, created_by)
tender_workflow_template_steps(id, template_id, seq, name, role, sla_hours,
                               requires_approval, approver_role)
```

Extend `tender_bid_workflow_steps` with: `template_step_id`, `sla_due_at`,
`sla_breached_at`, `approval_request_id`, `assignee_id`.

- New screen: **Workflow Templates** (`/tenders/workflow-templates`) — CRUD, clone, set default per tender type.
- On tender create, instantiate steps from selected template; compute `sla_due_at` from `sla_hours`.
- Stage-gate: steps flagged `requires_approval` create an `approval_request` via existing approvals engine; next step blocked until approved.
- Escalation: pg_cron hourly scans overdue steps → notification to assignee + manager, marks `sla_breached_at`.
- Detail-page Workflow tab shows timeline with SLA badge (green / amber / red), approver, and "Advance / Reject / Reassign" actions.

## Phase 3 — BOQ pricing sheet & cost estimation

New tables:

```text
tender_boqs(id, tender_id, name, currency, status, version)
tender_boq_lines(id, boq_id, sr_no, description, uom, qty,
                 material_cost, labour_cost, equipment_cost, subcontract_cost,
                 overhead_pct, margin_pct, unit_rate, total, hsn_sac_id)
tender_boq_summary(view: sums per boq with cost, overhead, margin, quoted)
```

- Screen: detail-page **BOQ tab** upgraded — spreadsheet-style editor (add row, paste from Excel, reorder, group).
- Import: XLSX upload → parse → map columns → preview → commit (uses existing xlsx utility).
- Costing rollup: material + labour + equipment + subcontract + overhead% → cost; margin% → **unit rate**; auto-total.
- Compare vs `rate_contracts` / `item_master` — suggests last-used rate; flags variance > threshold.
- Version snapshot on submit; "Copy from previous tender" action.
- KPI card on tender detail: Estimated Cost | Quoted Value | Margin % | Break-even.

## Phase 4 — e-Submission automation (portal login + upload)

Scope: framework + one adapter (GeM) first; IREPS / eProc later behind same interface.

- New table `tender_submission_jobs(id, tender_id, portal_id, status, log,
  started_at, finished_at, screenshots[])`.
- New server route `POST /api/public/hooks/submit-tender` (called from UI + cron retry) that:
  1. Loads encrypted portal credentials via existing `tender_portal_credentials`.
  2. Loads bid-pack documents from storage.
  3. Runs adapter (Playwright script) on a **background worker** — NOT inside the Cloudflare Worker (Workers can't run Playwright). Options: Browserless.io API or a self-hosted runner; will require a `BROWSERLESS_TOKEN` secret.
  4. Streams progress + screenshots back; final status recorded.
- UI: **Submission tab** gains "Automated Submit" panel — pre-flight checklist (all docs uploaded, EMD ready, DSC captured), Start button, live log viewer, downloadable evidence PDF.
- Manual override: mark as submitted with acknowledgement number + attachment (works today; keeps working when automation is off).

**Prerequisite decision**: since Playwright can't run in-Worker, we'll need a browser runner. I'll ask you to confirm Browserless.io (fastest) vs self-hosted before Phase 4 starts.

## Phase 5 — Optional Superworks-inspired additions (only if wanted)

After reviewing Superworks's premium features against your current app, these are the items you don't already have:

1. **Global command palette** (⌘K) — quick jump to any tender / employee / PO.
2. **Announcements module** — company-wide banners + email push (light lift).
3. **Wishes board** (birthdays / anniversaries auto-post) — cosmetic.
4. **Kiosk mode punch** — tablet-based check-in with face capture (uses existing attendance).
5. **Custom dashboard widgets per role** — drag/drop dashboard.
6. **Data export center** — one place for all module exports with schedules.

Everything else in Superworks premium (HRMS core, payroll, PMS, attendance, expenses, recruitment, assets, projects, helpdesk, org chart, employee self-service, docs, chat, geofence) already exists in your app. I recommend **skipping full parity** and only picking items you actually want from the list above.

---

## Suggested delivery order

1. Phase 1 (audit + polish) — safe, no schema risk. ~1 iteration.
2. Phase 2 (workflow templates + SLA) — schema + UI. ~1 iteration.
3. Phase 3 (BOQ pricing) — schema + spreadsheet UI. ~1–2 iterations.
4. Phase 4 (e-Submission) — needs Browserless decision + secret. ~1–2 iterations.
5. Phase 5 items you tick — each ~½ iteration.

## What I need from you to start

- **Confirm phase order** above (or reorder).
- **Phase 2**: OK to instantiate template steps on tender create (existing steps stay untouched)?
- **Phase 4**: Browserless.io (I'll request `BROWSERLESS_TOKEN`) or defer automation?
- **Phase 5**: which of the 6 items (if any) should I include?

I'll start Phase 1 the moment you approve.
