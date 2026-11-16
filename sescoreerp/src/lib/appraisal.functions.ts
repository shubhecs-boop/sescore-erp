// Appraisals — AI-suggested rating & increment from KPI scores and manager notes.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

export const suggestAppraisal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      appraisal_id: z.string().uuid(),
      employee: z.object({ name: z.string(), designation: z.string().nullable().optional(), department: z.string().nullable().optional(), ctc_annual: z.number().nullable().optional() }),
      cycle_label: z.string(),
      kpis: z.array(z.object({ name: z.string(), weight: z.number(), target: z.string().nullable().optional(), achieved: z.string().nullable().optional(), score: z.number().nullable().optional() })),
      manager_rating: z.number().nullable().optional(),
      manager_comments: z.string().max(4000).nullable().optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI gateway not configured (LOVABLE_API_KEY).");
    const prompt = `You are an HR analyst for an Indian construction & ELV contractor. Based on the appraisal data, suggest a fair rating and increment.
Return ONLY JSON: {"suggested_rating":number (1-5, one decimal),"suggested_increment_pct":number (0-25, one decimal),"summary":string (3-4 sentences),"strengths":[string],"improvements":[string]}
Guidance: weighted KPI score 90%+ → 4.5-5 and 12-18% increment; 75-89% → 3.5-4.4 and 8-12%; 60-74% → 2.5-3.4 and 4-7%; below 60% → under 2.5 and 0-3%. Blend with the manager's rating if given; be consistent and explain briefly.
DATA: ${JSON.stringify({ employee: data.employee, cycle: data.cycle_label, kpis: data.kpis, manager_rating: data.manager_rating ?? null, manager_comments: data.manager_comments ?? null })}`;
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: MODEL, messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" } }),
    });
    if (res.status === 429) throw new Error("AI gateway rate limited — try again in a minute.");
    if (res.status === 402) throw new Error("AI credits exhausted.");
    if (!res.ok) throw new Error(`AI gateway error ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    let p: any = {};
    try { p = JSON.parse(json.choices?.[0]?.message?.content ?? "{}"); } catch { throw new Error("AI returned an unreadable answer."); }
    const rating = Math.max(1, Math.min(5, Number(p.suggested_rating) || 0));
    const inc = Math.max(0, Math.min(25, Number(p.suggested_increment_pct) || 0));
    const summary = [p.summary, p.strengths?.length ? `Strengths: ${p.strengths.join("; ")}` : null, p.improvements?.length ? `To improve: ${p.improvements.join("; ")}` : null].filter(Boolean).join("\n");
    const { error } = await context.supabase.from("appraisals").update({ ai_suggested_rating: rating, ai_suggested_increment_pct: inc, ai_summary: summary }).eq("id", data.appraisal_id);
    if (error) throw new Error(error.message);
    return { rating, increment_pct: inc, summary };
  });
