import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyRole } from "@/lib/rbac-server";
import { z } from "zod";

async function firecrawlPost<T>(apiKey: string, endpoint: "scrape" | "search", payload: Record<string, unknown>): Promise<T> {
  if (!apiKey) throw new Error("Firecrawl not connected");
  const res = await fetch(`https://api.firecrawl.dev/v1/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Firecrawl ${endpoint} ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

async function scrapeWithFirecrawl(apiKey: string, url: string) {
  return firecrawlPost<any>(apiKey, "scrape", {
    url,
    formats: ["markdown"],
    onlyMainContent: true,
  });
}

async function searchWithFirecrawl(apiKey: string, query: string, tbs: string) {
  return firecrawlPost<any>(apiKey, "search", {
    query,
    limit: 15,
    tbs,
    scrapeOptions: { formats: ["markdown"] },
  });
}

function firecrawlMarkdown(result: any): string {
  return result?.markdown ?? result?.data?.markdown ?? result?.data?.content ?? "";
}



// ---------- helpers ----------
const TENDER_ROLES = ["super_admin", "admin", "tender_manager"] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = any;

async function callAI(model: string, messages: any[], jsonMode = false) {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY not configured");
  const body: any = { model, messages };
  if (jsonMode) body.response_format = { type: "json_object" };
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 429) throw new Error("AI rate limit — please retry in a minute.");
  if (res.status === 402) throw new Error("AI credits exhausted — top up Lovable AI in Settings.");
  if (!res.ok) throw new Error(`AI gateway ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

// ---------- AI: analyze tender text/url ----------
export const aiAnalyzeTender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      text: z.string().optional(),
      url: z.string().url().optional(),
      companyProfile: z.string().optional(),
    }).refine((d) => d.text || d.url, "Need text or URL")
  )
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    let body = data.text ?? "";
    if (!body && data.url) {
      const r = await scrapeWithFirecrawl(process.env.FIRECRAWL_API_KEY!, data.url);
      body = firecrawlMarkdown(r);
    }
    body = body.slice(0, 30000);

    const profile = data.companyProfile ?? "SES Projects Pvt Ltd — Indian EPC company, Electrical, ELV, Fire, BMS, HVAC. Annual turnover ~50 Cr. Class A electrical contractor. ISO 9001/14001.";

    const sys = `You are an expert Indian government tender analyst. Return ONLY valid JSON matching this schema:
{
  "title": string,
  "tender_no_external": string|null,
  "client": string|null,
  "scope": string,
  "category": string,
  "location": string|null,
  "estimated_value": number|null,
  "emd_amount": number|null,
  "tender_fee": number|null,
  "bid_security": number|null,
  "publish_date": string|null,
  "submission_deadline": string|null,
  "pre_bid_date": string|null,
  "eligibility": string[],
  "documents_required": string[],
  "red_flags": string[],
  "summary": string,
  "ai_eligibility_score": number,
  "ai_win_probability": number,
  "ai_reasoning": string
}
Dates ISO 8601. Scores 0-100. Score against this company: ${profile}`;

    const raw = await callAI("google/gemini-2.5-flash", [
      { role: "system", content: sys },
      { role: "user", content: `Analyze this tender:\n\n${body}` },
    ], true);

    try {
      return { ok: true as const, analysis: JSON.parse(raw) };
    } catch {
      return { ok: false as const, error: "AI returned non-JSON", raw };
    }
  });

// ---------- AI: insight panel for an existing tender ----------
export const aiTenderInsight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const sb = context.supabase;
    const { data: t } = await sb.from("tenders").select("*").eq("id", data.tender_id).single();
    if (!t) throw new Error("Tender not found");
    const prompt = `Tender: ${t.title}\nClient: ${t.client_id ?? "-"}\nValue: ${t.estimated_value}\nDeadline: ${t.submission_deadline}\nScope: ${t.ai_scope ?? t.notes}\nEligibility: ${JSON.stringify(t.eligibility_json)}`;
    const out = await callAI("google/gemini-2.5-flash-lite", [
      { role: "system", content: "You are an EPC bid strategist. In <150 words give: 1) Should we bid (Yes/No/Maybe + why), 2) Top 3 risks, 3) Competitive edge angle. Use crisp bullets." },
      { role: "user", content: prompt },
    ]);
    await sb.from("tenders").update({ ai_summary: out, last_ai_analyzed_at: new Date().toISOString() }).eq("id", data.tender_id);
    return { insight: out };
  });

// ---------- AI: full scoring (summary + red flags + eligibility + win prob) ----------
async function scoreTenderInternal(sb: Sb, tenderId: string) {
  const { data: t } = await sb.from("tenders").select("*").eq("id", tenderId).single();
  if (!t) throw new Error("Tender not found");

  // If portal_url and no scope, try to enrich from the page
  let scope = t.ai_scope ?? t.notes ?? "";
  if (!scope && t.portal_url && process.env.FIRECRAWL_API_KEY) {
    try {
      const r = await scrapeWithFirecrawl(process.env.FIRECRAWL_API_KEY!, t.portal_url);
      scope = firecrawlMarkdown(r).slice(0, 12000);
    } catch { /* ignore enrichment failure */ }
  }

  const profile = "SES Projects Pvt Ltd — Indian EPC, Electrical/ELV/Fire/BMS/HVAC. Class A electrical contractor, ISO 9001/14001, ~50 Cr turnover, 8+ yrs PSU experience.";
  const sys = `You are an expert Indian government tender analyst. Return ONLY valid JSON:
{
  "summary": string (3-5 line executive summary),
  "scope": string (1-2 line scope of work),
  "red_flags": string[] (max 6 — onerous clauses, weird eligibility, unrealistic timeline, payment risk, etc.),
  "eligibility_score": integer 0-100 (how well does this company qualify),
  "win_probability": integer 0-100 (likelihood of winning),
  "reasoning": string (2-3 lines explaining the scores)
}
Score against this company: ${profile}`;

  const userMsg = `Tender: ${t.title}
External No: ${t.tender_no_external ?? "-"}
Portal: ${t.portal ?? "-"}
Client: ${t.client_id ?? "-"}
Value: ${t.estimated_value ?? "?"}
EMD: ${t.emd_amount ?? "?"}
Category: ${t.category ?? "-"}
Location: ${t.location ?? "-"}
Submission deadline: ${t.submission_deadline ?? "-"}
Pre-bid: ${t.pre_bid_date ?? "-"}
Existing eligibility: ${JSON.stringify(t.eligibility_json ?? {})}
Scope/notes:
${scope || "(none)"}`;

  const raw = await callAI("google/gemini-2.5-flash-lite", [
    { role: "system", content: sys },
    { role: "user", content: userMsg },
  ], true);

  let parsed: any;
  try { parsed = JSON.parse(raw); } catch { throw new Error("AI returned non-JSON"); }

  const update = {
    ai_summary: parsed.summary ?? null,
    ai_scope: parsed.scope ?? scope?.slice(0, 500) ?? null,
    ai_red_flags: parsed.red_flags ?? [],
    ai_eligibility_score: typeof parsed.eligibility_score === "number" ? parsed.eligibility_score : null,
    ai_win_probability: typeof parsed.win_probability === "number" ? parsed.win_probability : null,
    last_ai_analyzed_at: new Date().toISOString(),
  };
  await sb.from("tenders").update(update).eq("id", tenderId);
  return { ok: true as const, ...update, reasoning: parsed.reasoning };
}

export const aiScoreTender = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    return scoreTenderInternal(context.supabase, data.tender_id);
  });

export const aiScoreUnscoredTenders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ limit: z.number().min(1).max(50).default(10) }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const sb = context.supabase;
    const { data: pending } = await sb.from("tenders")
      .select("id,title").is("ai_win_probability", null)
      .order("created_at", { ascending: false }).limit(data.limit);
    const results: any[] = [];
    for (const t of pending ?? []) {
      try {
        const r = await scoreTenderInternal(sb, t.id);
        results.push({ id: t.id, title: t.title, ok: true, eligibility: r.ai_eligibility_score, win: r.ai_win_probability });
      } catch (e: any) {
        results.push({ id: t.id, title: t.title, ok: false, error: e.message });
      }
    }
    return { processed: results.length, results };
  });


// ---------- AI: daily brief ----------
export const aiDailyBrief = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
  const sb = context.supabase;
  const { data: tenders } = await sb
    .from("tenders")
    .select("title,estimated_value,submission_deadline,ai_win_probability,status,portal")
    .gte("submission_deadline", new Date().toISOString())
    .order("submission_deadline", { ascending: true })
    .limit(30);
  if (!tenders?.length) return { brief: "No upcoming tenders in the system. Run the AI scraper to fetch fresh ones." };
  const out = await callAI("google/gemini-2.5-flash-lite", [
    { role: "system", content: "You are the CEO's morning briefer. In 4-5 lines summarize the tender pipeline: count, total value, hottest opportunity (highest win-prob), urgent deadlines (<48h). Sharp, executive tone." },
    { role: "user", content: JSON.stringify(tenders) },
  ]);
  return { brief: out };
});

// ---------- Scraper: one portal ----------
// Scraping touches portals (system-level) and inserts tenders. Uses admin client
// loaded inside the handler — but is role-gated to tender managers/admins.
// Core scrape logic — callable from server fns (after auth) OR from cron
// hooks (after CRON_SECRET check). Caller is responsible for authorization.
export async function _scrapePortalCore(portalId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sb = supabaseAdmin;
  const { data: portal, error: pErr } = await sb.from("tender_portals").select("*").eq("id", portalId).single();
  if (pErr || !portal) throw new Error("Portal not found");



    const { data: job, error: jobErr } = await sb.from("tender_scrape_jobs")
      .insert({ portal_id: portal.id, status: "running" })
      .select().single();
    if (jobErr || !job) {
      return { ok: false, status: "error" as const, error_message: `Could not create scrape job: ${jobErr?.message ?? "unknown error"}`, error: jobErr?.message ?? "job insert failed", found: 0, new: 0, log: [] as string[] };
    }

    const log: string[] = [];
    let foundCount = 0;
    let newCount = 0;
    try {
      const fcKey = process.env.FIRECRAWL_API_KEY;
      if (!fcKey) throw new Error("FIRECRAWL_API_KEY is not set on the server (add it in Vercel → Settings → Environment Variables and redeploy)");
      if (!process.env.LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not set on the server — AI extraction of tenders can't run");

      const keywords = (portal.keywords ?? []).join(" OR ") || "tender";
      const maxAgeDays = portal.max_age_days ?? 30;
      const tbs = maxAgeDays <= 1 ? "qdr:d"
        : maxAgeDays <= 7 ? "qdr:w"
        : maxAgeDays <= 31 ? "qdr:m"
        : "qdr:y";
      log.push(`Searching ${portal.name} [${portal.state ?? "?"}, prio ${portal.state_priority ?? 3}] last ${maxAgeDays}d for: ${keywords}`);

      const domain = new URL(portal.base_url).hostname.replace(/^www\./, "");
      const stateHint = portal.state ? ` ${portal.state}` : "";
      const query = `site:${domain} ${keywords}${stateHint} latest tender notice`;
      const searchRes = await searchWithFirecrawl(fcKey, query, tbs);
      const results = searchRes.web ?? searchRes.data ?? searchRes.results?.web ?? [];
      log.push(`Search returned ${results.length} hits (tbs=${tbs})`);

      const cutoff = new Date(Date.now() - maxAgeDays * 86400_000);

      for (const r of results.slice(0, 10)) {
        foundCount++;
        const text = (r.markdown ?? r.description ?? "").slice(0, 8000);
        if (text.length < 200) { log.push(`Skip: too short ${r.url}`); continue; }

        const sys = `Extract a single tender notice from the page. Return ONLY JSON:
{"title":string,"tender_no_external":string|null,"estimated_value":number|null,"emd_amount":number|null,"publish_date":string|null,"submission_deadline":string|null,"category":string|null,"location":string|null,"state":string|null,"summary":string,"is_relevant":boolean}
- state: the Indian state the work is in (e.g. "Gujarat", "Maharashtra"); null if national/unknown
- publish_date & submission_deadline: ISO 8601 dates
- is_relevant=true only if it's a real tender notice in electrical/ELV/fire/BMS/HVAC/EPC scope AND the publish_date is within the last ${maxAgeDays} days (skip archived/expired notices)`;
        let parsed: any;
        try {
          const raw = await callAI("google/gemini-2.5-flash-lite", [
            { role: "system", content: sys },
            { role: "user", content: `URL: ${r.url}\n\n${text}` },
          ], true);
          parsed = JSON.parse(raw);
        } catch (e: any) {
          log.push(`AI parse fail ${r.url}: ${e.message}`); continue;
        }
        if (!parsed?.is_relevant || !parsed?.title) { log.push(`Skip irrelevant ${r.url}`); continue; }

        if (parsed.publish_date) {
          const pd = new Date(parsed.publish_date);
          if (!isNaN(pd.getTime()) && pd < cutoff) {
            log.push(`Skip stale (${parsed.publish_date}): ${parsed.title}`);
            continue;
          }
        }
        if (parsed.submission_deadline) {
          const sd = new Date(parsed.submission_deadline);
          if (!isNaN(sd.getTime()) && sd < new Date()) {
            log.push(`Skip closed (${parsed.submission_deadline}): ${parsed.title}`);
            continue;
          }
        }

        const ins = {
          title: parsed.title,
          tender_no_external: parsed.tender_no_external,
          portal: portal.slug,
          portal_url: r.url,
          source: portal.name,
          source_portal_id: portal.id,
          estimated_value: parsed.estimated_value,
          emd_amount: parsed.emd_amount,
          publish_date: parsed.publish_date,
          submission_deadline: parsed.submission_deadline,
          category: parsed.category,
          location: parsed.location,
          state: parsed.state ?? portal.state ?? null,
          ai_summary: parsed.summary,
          status: "identified" as const,
          scraped_at: new Date().toISOString(),
          scrape_job_id: job.id,
          company_id: portal.company_id,
        };
        const { data: inserted, error: insErr } = await sb.from("tenders").insert(ins).select("id").single();
        if (insErr) {
          if ((insErr as any).code === "23505") { log.push(`Dup ${parsed.tender_no_external ?? parsed.title}`); continue; }
          log.push(`Insert fail: ${insErr.message}`); continue;
        }
        newCount++;
        log.push(`+ [${ins.state ?? "?"}] ${parsed.title}`);
        if (inserted?.id) {
          try {
            const s = await scoreTenderInternal(sb, inserted.id);
            log.push(`  ↳ scored: elig=${s.ai_eligibility_score} win=${s.ai_win_probability}`);
          } catch (e: any) {
            log.push(`  ↳ score fail: ${e.message}`);
          }
        }
      }

      await sb.from("tender_scrape_jobs").update({
        status: "success", finished_at: new Date().toISOString(),
        found_count: foundCount, new_count: newCount, log: { lines: log },
      }).eq("id", job.id);
      const nextAt = new Date(Date.now() + (portal.cron_minutes ?? 1440) * 60_000).toISOString();
      await sb.from("tender_portals").update({
        last_scraped_at: new Date().toISOString(), last_scrape_status: "success",
        next_scrape_at: nextAt,
      }).eq("id", portal.id);

      return { ok: true, status: "success" as const, found: foundCount, new: newCount, log };
    } catch (e: any) {
      await sb.from("tender_scrape_jobs").update({
        status: "error", finished_at: new Date().toISOString(),
        error_message: e.message, found_count: foundCount, new_count: newCount, log: { lines: log },
      }).eq("id", job.id);
      const retryAt = new Date(Date.now() + 30 * 60_000).toISOString();
      await sb.from("tender_portals").update({
        last_scraped_at: new Date().toISOString(), last_scrape_status: "error",
        next_scrape_at: retryAt,
      }).eq("id", portal.id);
      return { ok: false, status: "error" as const, error_message: e.message, error: e.message, found: foundCount, new: newCount, log };
    }
}

// Thin server-fn wrapper for the UI (auth required).
export const scrapePortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ portal_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    return _scrapePortalCore(data.portal_id);
  });

// Cron-callable helpers (NO auth middleware — caller must verify).
export async function _scrapeDuePortalsCore() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: portals } = await supabaseAdmin
    .from("tender_portals")
    .select("id,name,state,state_priority")
    .eq("is_active", true)
    .or("next_scrape_at.is.null,next_scrape_at.lte." + new Date().toISOString())
    .order("state_priority", { ascending: true })
    .order("next_scrape_at", { ascending: true, nullsFirst: true });
  const results: any[] = [];
  for (const p of portals ?? []) {
    try {
      const r = await _scrapePortalCore(p.id);
      results.push({ portal: p.name, state: p.state, priority: p.state_priority, ...r });
    } catch (e: any) {
      results.push({ portal: p.name, state: p.state, ok: false, error: e.message });
    }
  }
  return { due: portals?.length ?? 0, results };
}

export async function _scrapeAllPortalsCore() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: portals } = await supabaseAdmin
    .from("tender_portals")
    .select("id,name,state,state_priority")
    .eq("is_active", true)
    .order("state_priority", { ascending: true })
    .order("name", { ascending: true });
  const results: any[] = [];
  for (const p of portals ?? []) {
    try {
      const r = await _scrapePortalCore(p.id);
      results.push({ portal: p.name, state: p.state, priority: p.state_priority, ...r });
    } catch (e: any) {
      results.push({ portal: p.name, state: p.state, ok: false, error: e.message });
    }
  }
  return { results };
}

// ---------- Scrape ALL active portals (manual "run all now") ----------
export const scrapeAllPortals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    return _scrapeAllPortalsCore();
  });

// ---------- Scrape only portals whose cadence is DUE (UI manual trigger) ----------
export const scrapeDuePortals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    return _scrapeDuePortalsCore();
  });

// ---------- AI: extract text from a tender document URL ----------
export const aiExtractDocText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ document_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const sb = context.supabase;
    const { data: doc } = await sb.from("tender_documents").select("*").eq("id", data.document_id).single();
    if (!doc) throw new Error("Document not found");
    if (!doc.file_url) throw new Error("Document has no URL to scrape");
    const fcKey = process.env.FIRECRAWL_API_KEY;
    if (!fcKey) throw new Error("Firecrawl not connected");
    const r = await scrapeWithFirecrawl(fcKey, doc.file_url);
    const md = firecrawlMarkdown(r).slice(0, 60000);
    if (!md) throw new Error("Could not extract any text");

    const summary = await callAI("google/gemini-2.5-flash-lite", [
      { role: "system", content: "Summarize this tender document in 6-10 bullet points covering: scope, eligibility, key dates, financial requirements, and any unusual clauses. Plain text bullets only." },
      { role: "user", content: md.slice(0, 20000) },
    ]);
    const combined = `## AI Summary\n${summary}\n\n## Extracted Content\n${md}`;
    await sb.from("tender_documents").update({ ai_extracted_text: combined }).eq("id", data.document_id);
    return { ok: true, length: combined.length };
  });

// ---------- Phase B: AI Tender Assistant ----------
async function buildTenderContext(sb: Sb, tenderId: string) {
  const [{ data: t }, { data: elig }, { data: docs }, { data: emd }, { data: ms }, { data: wf }] = await Promise.all([
    sb.from("tenders").select("*").eq("id", tenderId).single(),
    sb.from("tender_eligibility_items").select("criterion,category,required,status,notes").eq("tender_id", tenderId),
    sb.from("tender_documents").select("title,doc_type,ai_extracted_text").eq("tender_id", tenderId),
    sb.from("tender_emd_bg").select("instrument_type,bank_name,amount,validity_date,status").eq("tender_id", tenderId),
    sb.from("tender_milestones").select("milestone_type,due_date,completed_at,notes").eq("tender_id", tenderId),
    sb.from("tender_bid_workflow_steps").select("step_name,status,due_at,completed_at").eq("tender_id", tenderId).order("sort_order"),
  ]);
  if (!t) throw new Error("Tender not found");
  const docSummaries = (docs ?? []).map((d: any) => `• ${d.title} (${d.doc_type ?? "doc"}): ${(d.ai_extracted_text ?? "").slice(0, 1500)}`).join("\n");
  return `# Tender
Title: ${t.title}
External No: ${t.tender_no_external ?? "-"}
Portal: ${t.portal ?? "-"} | Client: ${t.client_id ?? "-"}
Estimated Value: ${t.estimated_value ?? "?"} | EMD: ${t.emd_amount ?? "?"}
Category: ${t.category ?? "-"} | Location: ${t.location ?? "-"}
Submission deadline: ${t.submission_deadline ?? "-"} | Pre-bid: ${t.pre_bid_date ?? "-"}
Scope: ${t.ai_scope ?? t.notes ?? "(none)"}
AI summary: ${t.ai_summary ?? "(none)"}
Red flags: ${JSON.stringify(t.ai_red_flags ?? [])}

# Eligibility checklist
${(elig ?? []).map((e: any) => `- [${e.status}] ${e.required ? "(req) " : ""}${e.criterion}${e.notes ? ` — ${e.notes}` : ""}`).join("\n") || "(none)"}

# EMD/BG
${(emd ?? []).map((e: any) => `- ${e.instrument_type} ${e.bank_name ?? ""} ₹${e.amount ?? "?"} valid ${e.validity_date ?? "-"} (${e.status})`).join("\n") || "(none)"}

# Milestones
${(ms ?? []).map((m: any) => `- ${m.milestone_type} due ${m.due_date}${m.completed_at ? " ✓" : ""}`).join("\n") || "(none)"}

# Workflow steps
${(wf ?? []).map((w: any) => `- [${w.status}] ${w.step_name}${w.due_at ? ` (due ${w.due_at})` : ""}${w.completed_at ? " ✓" : ""}`).join("\n") || "(none)"}

# Documents
${docSummaries || "(none)"}`;
}

export const aiTenderAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    tender_id: z.string().uuid(),
    history: z.array(z.object({ role: z.enum(["user","assistant"]), content: z.string() })).max(40).default([]),
    user_msg: z.string().min(1).max(4000),
  }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const ctx = await buildTenderContext(context.supabase, data.tender_id);
    const sys = `You are an EPC bid strategist for SES Projects Pvt Ltd (Indian electrical/ELV/Fire/BMS/HVAC EPC, Class A electrical contractor, ISO 9001/14001, ~50 Cr turnover). Answer concisely with crisp bullets, India/EPC context. When asked, draft pre-bid queries, eligibility responses, technical compliance statements, or bid/no-bid recommendation. Reference the tender data below.

${ctx}`;
    const reply = await callAI("google/gemini-2.5-flash", [
      { role: "system", content: sys },
      ...data.history,
      { role: "user", content: data.user_msg },
    ]);
    return { reply };
  });

export const aiSuggestEligibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const sb = context.supabase;
    const ctx = await buildTenderContext(sb, data.tender_id);
    const sys = `Extract a structured eligibility checklist for this Indian govt EPC tender. Return ONLY JSON:
{"items":[{"criterion":string,"category":"experience"|"financial"|"technical"|"legal"|"document"|"other","required":boolean}]}
Cover: turnover thresholds, similar-work experience, EPF/ESIC/GST registrations, ISO certs, OEM authorizations, manpower, machinery, blacklisting declaration, EMD, tender fee, MSME, etc. 8-20 items.`;
    const raw = await callAI("google/gemini-2.5-flash-lite", [
      { role: "system", content: sys },
      { role: "user", content: ctx },
    ], true);
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { throw new Error("AI returned non-JSON"); }
    const items = (parsed.items ?? []).filter((x: any) => x?.criterion);
    if (!items.length) return { inserted: 0 };
    const { data: existing } = await sb.from("tender_eligibility_items").select("criterion").eq("tender_id", data.tender_id);
    const have = new Set((existing ?? []).map((e: any) => String(e.criterion).toLowerCase().trim()));
    const rows = items
      .filter((x: any) => !have.has(String(x.criterion).toLowerCase().trim()))
      .map((x: any) => ({
        tender_id: data.tender_id,
        criterion: String(x.criterion).slice(0, 500),
        category: ["experience","financial","technical","legal","document","other"].includes(x.category) ? x.category : "other",
        required: x.required !== false,
        status: "pending",
      }));
    if (!rows.length) return { inserted: 0 };
    const { error } = await sb.from("tender_eligibility_items").insert(rows);
    if (error) throw new Error(error.message);
    return { inserted: rows.length };
  });

export const aiDraftPrebidQueries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const ctx = await buildTenderContext(context.supabase, data.tender_id);
    const sys = `Suggest 5-10 sharp pre-bid clarification queries for this tender. Return ONLY JSON:
{"queries":[{"subject":string,"query":string}]}
Focus: ambiguous scope, conflicting clauses, eligibility relaxation requests, payment terms, LD caps, BOQ omissions, OEM restrictions, BG conditions.`;
    const raw = await callAI("google/gemini-2.5-flash-lite", [
      { role: "system", content: sys },
      { role: "user", content: ctx },
    ], true);
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { throw new Error("AI returned non-JSON"); }
    return { queries: parsed.queries ?? [] };
  });

// ---------- Phase C: AI Document Pack Generator ----------

export const aiGenerateCoverLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const ctx = await buildTenderContext(context.supabase, data.tender_id);
    const sys = `You are drafting a formal bid cover letter on behalf of SES Projects Pvt Ltd (Indian EPC — Electrical/ELV/Fire/BMS/HVAC, Class A electrical contractor, ISO 9001/14001, ~50 Cr turnover). Write a professional, concise (250-400 word) cover letter addressed to the tender authority. Include: reference to tender no, brief company intro & relevant credentials, statement of full compliance with eligibility & technical specs, EMD/bid security particulars (placeholders if unknown), validity of bid (180 days), commitment to timely execution, and respectful closing. Plain text only — no markdown, no placeholders like [insert] except where genuinely unknown (use {{angle}} markers). Use Indian business letter conventions.`;
    const reply = await callAI("google/gemini-2.5-flash", [
      { role: "system", content: sys },
      { role: "user", content: ctx },
    ]);
    return { text: reply };
  });

export const aiGenerateCompliance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tender_id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertAnyRole(context.supabase, context.userId, [...TENDER_ROLES]);
    const ctx = await buildTenderContext(context.supabase, data.tender_id);
    const sys = `Draft a clause-by-clause Statement of Compliance for an Indian govt EPC tender. Use the eligibility checklist + scope from the tender data. Return ONLY JSON:
{"items":[{"clause":string,"requirement":string,"compliance":"Complied"|"Complied with deviation"|"Noted","remarks":string}]}
Produce 10-25 items covering eligibility, technical scope, OEM authorisations, EMD/BG, validity, delivery period, payment terms, LD, defects liability, taxes, statutory compliances. Keep each remark under 200 chars.`;
    const raw = await callAI("google/gemini-2.5-flash-lite", [
      { role: "system", content: sys },
      { role: "user", content: ctx },
    ], true);
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { throw new Error("AI returned non-JSON"); }
    return { items: parsed.items ?? [] };
  });
