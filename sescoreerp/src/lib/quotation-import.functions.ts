// Existing quotation (PDF / image) → structured quote with detailed line items.
// Same AI gateway pipeline as the client PO reader. The user reviews the result in
// the quotation form before saving; saved lines then feed line-item suggestions.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

export interface ExtractedQuoteLine {
  description: string;
  specification: string | null;
  hsn_sac: string | null;
  unit: string | null;
  qty: number | null;
  rate: number | null;
  tax_rate: number | null;
}
export interface ExtractedQuote {
  quote_no: string | null;
  quote_date: string | null;
  valid_until: string | null;
  client_name: string | null;
  title: string | null;
  terms: string | null;
  lines: ExtractedQuoteLine[];
  confidence: number | null;
}

export const extractQuotation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ file_path: z.string().min(1), bucket: z.string().default("documents"), mime: z.string().optional() }).parse)
  .handler(async ({ data, context }): Promise<{ quote: ExtractedQuote }> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI reading isn't set up on the server yet (LOVABLE_API_KEY is missing). Use the Excel import meanwhile.");

    const { data: blob, error } = await context.supabase.storage.from(data.bucket).download(data.file_path);
    if (error || !blob) throw new Error(error?.message ?? "Could not read the uploaded file");
    if (blob.size > 12 * 1024 * 1024) throw new Error("File too large for extraction (max 12 MB)");
    const buf = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 0x8000)));
    const mime = data.mime || blob.type || "application/pdf";
    const dataUrl = `data:${mime};base64,${btoa(binary)}`;

    const prompt = `You are reading a commercial QUOTATION / offer issued by an Indian ELV, electrical, solar and construction contractor to its client.
Extract it and return ONLY valid JSON with exactly these keys:
{"quote_no":string|null,"quote_date":"yyyy-mm-dd"|null,"valid_until":"yyyy-mm-dd"|null,"client_name":string|null,"title":string|null,"terms":string|null,
"lines":[{"description":string,"specification":string|null,"hsn_sac":string|null,"unit":string|null,"qty":number|null,"rate":number|null,"tax_rate":number|null}],
"confidence":number}
Rules:
- One entry in "lines" per priced item, in document order. Skip sub-total, tax and grand-total rows.
- "description" = the short item name (e.g. "4MP IP Dome Camera"). "specification" = every technical detail given for that item:
  make / brand, model number, ratings, sizes, materials, standards, warranty. Keep it complete, use "; " between details.
- "rate" = unit price before tax, plain number. "tax_rate" = GST percent for the line (e.g. 18), or the document's GST rate if only given overall.
- "unit" like Nos, Mtr, Set, Lot, Sqft, Kw, Job. Dates as yyyy-mm-dd. Use null when a value is absent.
- "title" = 5-12 word name of what is being quoted. "terms" = payment, delivery and warranty terms as short lines.`;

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
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    let parsed: any = {};
    try { parsed = JSON.parse(body.choices?.[0]?.message?.content ?? "{}"); }
    catch { throw new Error("Could not read this quotation — try the Excel import instead."); }

    const num = (v: unknown) => {
      if (v === null || v === undefined || v === "") return null;
      const n = Number(String(v).replace(/[^\d.-]/g, ""));
      return Number.isFinite(n) ? n : null; // keeps a real 0 (e.g. 0% GST)
    };
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const quote: ExtractedQuote = {
      quote_no: str(parsed.quote_no), quote_date: date(parsed.quote_date), valid_until: date(parsed.valid_until),
      client_name: str(parsed.client_name), title: str(parsed.title), terms: str(parsed.terms),
      lines: Array.isArray(parsed.lines)
        ? parsed.lines.slice(0, 200).filter((l: any) => str(l?.description)).map((l: any) => ({
            description: str(l.description)!, specification: str(l.specification), hsn_sac: str(l.hsn_sac), unit: str(l.unit),
            qty: num(l.qty), rate: num(l.rate), tax_rate: num(l.tax_rate),
          }))
        : [],
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
    };
    return { quote };
  });
