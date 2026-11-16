// Plain-language explanations shown as ⓘ tooltips across the project screens.
// Keep each `en` to one sentence a site engineer or accountant can read in 3 seconds;
// `hi` is the same idea in Hinglish for field teams.

export interface HelpText { en: string; hi: string }

export const HELP: Record<string, HelpText> = {
  /* ---- Money ---- */
  contract_value: { en: "Total value of the contract signed with the client.", hi: "Client ke saath sign hue contract ki kul value." },
  approved_budget: { en: "What we planned to spend, from the budget lines added in the EVM tab.", hi: "Humne kitna kharch karne ka plan banaya — EVM tab ke budget lines se." },
  actual_expense: { en: "Money already spent: vendor invoices + subcontractor bills + fuel + approved expense claims.", hi: "Jo paisa kharch ho chuka: vendor bills + subcontractor bills + fuel + approved claims." },
  committed_cost: { en: "Open purchase orders not yet invoiced — this money is already promised.", hi: "Jo POs jaari hain par bill abhi nahi aaya — ye paisa already promise ho chuka hai." },
  remaining: { en: "Budget (or contract value) minus actual and committed cost. Negative = over budget.", hi: "Budget (ya contract value) me se actual aur committed kharch ghata kar jo bacha. Minus = budget se zyada kharch." },
  billing: { en: "How much of the contract value has been billed to the client through RA bills.", hi: "Contract value ka kitna hissa RA bills ke zariye client ko bill ho chuka." },
  collection: { en: "How much of the invoiced amount the client has actually paid.", hi: "Jitna invoice kiya usme se client ne kitna paisa diya." },
  gross_billed: { en: "Total of all RA bills before retention and advance recovery.", hi: "Sab RA bills ka total, retention aur advance katne se pehle." },
  retention_held: { en: "Money the client holds back from each bill as security; released after defect liability period.", hi: "Client har bill se security ke taur par jo paisa rokta hai; defect period ke baad milta hai." },
  mobilization: { en: "Advance received from client at start, recovered gradually from each RA bill.", hi: "Shuru me client se mila advance, jo har RA bill se thoda-thoda kat-ta hai." },
  outstanding: { en: "Invoiced but not yet received from the client.", hi: "Invoice bheja par client se paisa abhi nahi aaya." },
  order_book: { en: "Sum of contract values of all projects.", hi: "Sab projects ki contract value ka total." },

  /* ---- Schedule ---- */
  progress: { en: "Overall physical completion. Uses the project's progress % or, if 0, the weighted completion of milestones.", hi: "Kaam kitna ho gaya. Project ka progress % ya milestones ka weighted total." },
  time_elapsed: { en: "How much of the planned duration (start → planned completion) has passed.", hi: "Start se planned completion tak ka kitna samay beet chuka." },
  vs_plan: { en: "Progress minus time elapsed. Negative means work is behind schedule.", hi: "Progress me se beeta samay ghataya. Minus = kaam samay se peeche." },
  trend: { en: "Dashed line = planned progress by month (from milestone dates). Solid line = actual progress from daily reports.", hi: "Dotted line = plan (milestone dates se). Solid line = asli progress (daily reports se)." },
  milestones: { en: "Key stages of the project with a target date and a weight. Completing them moves the progress %.", hi: "Project ke mukhya stages, har ek ki target date aur weight. Ye poore hone par progress % badhta hai." },
  days_remaining: { en: "Days left until the planned completion date.", hi: "Planned completion date tak kitne din bache." },
  health: { en: "On Track / At Risk / Delayed, judged from schedule slip, late milestones, budget burn and overdue payments.", hi: "On Track / At Risk / Delayed — schedule, late milestones, budget aur overdue payments dekh kar." },

  /* ---- Site ---- */
  manpower: { en: "Workers on site as per the latest daily site report (DSR).", hi: "Latest daily site report (DSR) ke hisaab se site par kitne log." },
  dsr_approve: { en: "Daily site reports submitted by the site team that the PM has not approved yet.", hi: "Site team ne jo DSR bheje par PM ne abhi approve nahi kiye." },
  snags: { en: "Defects or pending fixes noticed on site (punch list).", hi: "Site par mili kamiyaan jo theek karni hain (punch list)." },
  rfis: { en: "Requests for Information — questions from site to the designer/client that are blocking work.", hi: "RFI — site se designer/client ko bheje sawaal jinke bina kaam ruka hai." },
  ncrs: { en: "Non-Conformance Reports — quality failures that must be corrected and closed.", hi: "NCR — quality me gadbad jo sudhar kar close karni hai." },
  incidents: { en: "Safety incidents reported on site that are still under investigation.", hi: "Site par hui safety ghatnaayein jinki jaanch abhi chal rahi hai." },
  permits: { en: "Permits to Work currently valid (hot work, height, confined space, etc.).", hi: "Abhi valid Permit-to-Work (hot work, height, confined space, etc.)." },
  qa_pass: { en: "Share of QA inspections that passed.", hi: "Kitne % QA inspections pass hue." },
  work_items: { en: "All open site items in one place: snags + RFIs + NCRs + handover checklist, by stage.", hi: "Site ke sab pending kaam ek jagah: snags + RFIs + NCRs + handover checklist, stage ke hisaab se." },
  timeline: { en: "Latest site events — daily reports, inspections, toolbox talks and permits.", hi: "Site ke latest events — daily reports, inspections, toolbox talks, permits." },

  /* ---- Management ---- */
  actions: { en: "Things that need a decision or follow-up right now, found automatically from live data.", hi: "Jin cheezon par abhi decision ya follow-up chahiye — live data se khud detect hui." },
  risks: { en: "Risks detected from live data. Score = Probability (1-5) × Impact (1-5). 16+ critical, 10+ high.", hi: "Live data se mile risks. Score = Probability (1-5) × Impact (1-5). 16+ critical, 10+ high." },
  activity: { en: "Recent commercial events — bills, invoices, POs, work orders, NCRs, incidents.", hi: "Haal ke commercial events — bills, invoices, POs, work orders, NCRs, incidents." },
  subcontract: { en: "Work orders given to subcontractors, what they have billed, what we paid and what we hold back.", hi: "Subcontractors ko diye work orders, unke bills, payment aur roka hua paisa." },
  procurement: { en: "Purchase orders, material invoices and pending indents for this project.", hi: "Is project ke POs, material bills aur pending indents." },
  hseq: { en: "Health, Safety, Environment and Quality status for the site.", hi: "Site ki safety, environment aur quality ki sthiti." },
  ai: { en: "Ask questions in plain words. Answers use only this project's live data.", hi: "Seedhe shabdon me sawaal poochhein. Jawab sirf is project ke live data se." },
  view: { en: "Sections and numbers change by role: executives and PMs see everything, finance sees money, site sees site.", hi: "Role ke hisaab se alag dikhta hai: exec/PM ko sab, finance ko paisa, site ko site." },
  at_risk: { en: "Projects more than 5% behind schedule or with late milestones.", hi: "Jo projects schedule se 5% se zyada peeche hain ya jinke milestones late hain." },
  delayed: { en: "Projects past their end date or more than 15% behind schedule.", hi: "Jo projects end date paar kar chuke ya 15% se zyada peeche hain." },
};

/** What to do about an auto-detected management action, keyed by action id prefix. */
export function actionNextStep(id: string): string | null {
  const k = id.replace(/-[0-9a-f-]{8,}$/, "");
  const map: Record<string, string> = {
    "dsr-missing": "Ask the site engineer to file today's DSR from Site Reports.",
    "dsr-approve": "Open Site Reports, review and approve each submitted DSR.",
    "ms": "Open Milestones, update the completion % or move the target date with a reason.",
    "ra-pending": "Open RA Bills, verify quantities and move the bill to Submitted / Approved.",
    "sc-pending": "Open SC RA Bills, certify the quantities and release payment.",
    "ar-overdue": "Call the client's accounts team; share the invoice and due date.",
    "indents": "Open Procurement → Indents and approve or raise RFQs.",
    "rfi-stale": "Chase the consultant / client for a response, or escalate to the PM.",
    "ncr-late": "Open Quality → NCRs, record the corrective action and close.",
    "hse-open": "Complete the incident investigation and record the root cause.",
    "ptw-expiring": "Renew the permit or close it before it expires.",
    "snag-high": "Assign each snag to a contractor with a target date.",
    "budget-over": "Review open POs and subcontract bills; raise a variation if scope changed.",
    "alert": "Open Analytics → Anomalies to see what triggered it.",
    "budget-missing": "Open the EVM tab and add budget lines by cost head (Material, Subcontract, Equipment).",
    "ms-missing": "Open Milestones and add 5–10 stages with weightage adding up to 100%.",
  };
  return map[k] ?? map[k.split("-")[0]] ?? null;
}

/** Suggested mitigation for an auto-detected risk, keyed by risk id. */
export function riskSuggestion(id: string): string | null {
  const map: Record<string, string> = {
    "r-slip": "Re-plan the remaining milestones; add manpower or shifts on the critical path.",
    "r-overdue": "Agree a revised completion date with the client and record an extension of time.",
    "r-ms": "Update milestone dates and inform the client in writing.",
    "r-cost": "Freeze non-essential POs; compare actual vs BOQ rates for leakage.",
    "r-ar": "Escalate overdue invoices; consider pausing work per contract terms.",
    "r-ret": "Track the defect liability period and raise the retention release claim on time.",
    "r-ncr": "Prioritise NCRs by severity; assign owners and target dates.",
    "r-hse": "Close investigations fast; run a toolbox talk on the incident type.",
    "r-rfi": "Escalate unanswered RFIs to the PM / client weekly.",
    "r-labour": "Check with subcontractors for manpower; plan for the shortfall.",
    "r-mat": "Approve pending indents; check lead times with vendors.",
  };
  if (map[id]) return map[id];
  if (id.startsWith("r-alert")) return "Investigate the anomaly in Analytics and correct the entry if it is a data error.";
  return null;
}
