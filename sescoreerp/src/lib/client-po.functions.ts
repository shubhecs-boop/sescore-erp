// Client PO → structured fields. Reads an uploaded PDF/image from storage and asks the
// AI gateway (same pipeline as DMS OCR) to return the commercial fields so the
// Contract / Project forms can be pre-filled. The user always reviews before saving.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

export interface ExtractedPo {
  po_number: string | null;
  po_date: string | null;          // yyyy-mm-dd
  client_name: string | null;
  client_gstin: string | null;
  title: string | null;            // short description of the order / project
  total_value: number | null;      // INR, numeric
  start_date: string | null;
  end_date: string | null;         // completion / delivery date
  payment_terms: string | null;
  scope: string | null;            // 3-6 line scope summary
  site_address: string | null;
  line_items: { description: string; qty: number | null; unit: string | null; rate: number | null; amount: number | null }[];
  confidence: number | null;
}

export const extractClientPo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ file_path: z.string().min(1), bucket: z.string().default("documents"), mime: z.string().optional() }).parse)
  .handler(async ({ data, context }): Promise<{ fields: ExtractedPo }> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI gateway not configured (LOVABLE_API_KEY).");

    const { data: blob, error } = await context.supabase.storage.from(data.bucket).download(data.file_path);
    if (error || !blob) throw new Error(error?.message ?? "Could not read the uploaded file");
    if (blob.size > 12 * 1024 * 1024) throw new Error("File too large for extraction (max 12 MB)");
    const buf = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 0x8000)));
    const mime = data.mime || blob.type || "application/pdf";
    const dataUrl = `data:${mime};base64,${btoa(binary)}`;

    const prompt = `You are reading a client's Purchase Order / Work Order issued to a construction & ELV contractor in India.
Extract the commercial fields and return ONLY valid JSON with exactly these keys:
{"po_number":string|null,"po_date":"yyyy-mm-dd"|null,"client_name":string|null,"client_gstin":string|null,"title":string|null,
"total_value":number|null,"start_date":"yyyy-mm-dd"|null,"end_date":"yyyy-mm-dd"|null,"payment_terms":string|null,
"scope":string|null,"site_address":string|null,
"line_items":[{"description":string,"qty":number|null,"unit":string|null,"rate":number|null,"amount":number|null}],
"confidence":number}
Rules: total_value is the grand total in INR as a plain number (no commas/currency). Dates in ISO yyyy-mm-dd. If a value is absent use null.
"title" = a short 5-12 word name for the order (e.g. "CCTV & access control for Block B"). "scope" = 3-6 lines summarising the work.`;

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: dataUrl } }] }],
        response_format: { type: "json_object" },
      }),
    });
    if (res.status === 429) throw new Error("AI gateway rate limited — try again in a minute.");
    if (res.status === 402) throw new Error("AI credits exhausted.");
    if (!res.ok) throw new Error(`AI gateway error ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(raw); } catch { throw new Error("Could not read fields from this PO — please fill the form manually."); }

    const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(/[^\d.-]/g, "")) || null);
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const fields: ExtractedPo = {
      po_number: str(parsed.po_number), po_date: date(parsed.po_date), client_name: str(parsed.client_name), client_gstin: str(parsed.client_gstin),
      title: str(parsed.title), total_value: num(parsed.total_value), start_date: date(parsed.start_date), end_date: date(parsed.end_date),
      payment_terms: str(parsed.payment_terms), scope: str(parsed.scope), site_address: str(parsed.site_address),
      line_items: Array.isArray(parsed.line_items) ? parsed.line_items.slice(0, 100).map((l: any) => ({ description: String(l?.description ?? ""), qty: num(l?.qty), unit: str(l?.unit), rate: num(l?.rate), amount: num(l?.amount) })) : [],
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
    };
    return { fields };
  });
