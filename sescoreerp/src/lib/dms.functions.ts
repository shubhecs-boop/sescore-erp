// DMS — Document signatures, OCR (via Lovable AI), and retention server fns.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const OCR_MODEL = "google/gemini-2.5-flash";

// ---------- Signatures ----------
export const listSignatures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ document_id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("document_signatures")
      .select("*")
      .eq("document_id", data.document_id)
      .order("signed_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { rows: rows ?? [] };
  });

export const addSignature = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      document_id: z.string().uuid(),
      version: z.number().int().min(1).default(1),
      signer_name: z.string().min(1).max(160),
      signer_email: z.string().email().max(200).optional().nullable(),
      signer_role: z.string().max(120).optional().nullable(),
      signature_type: z.enum(["typed", "drawn", "uploaded"]).default("typed"),
      signature_data: z.string().min(1),
      notes: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;
    const { data: row, error } = await supabase
      .from("document_signatures")
      .insert({
        document_id: data.document_id,
        version: data.version,
        signer_user_id: userId,
        signer_name: data.signer_name,
        signer_email: data.signer_email ?? null,
        signer_role: data.signer_role ?? null,
        signature_type: data.signature_type,
        signature_data: data.signature_data,
        notes: data.notes ?? null,
        status: "signed",
        created_by: userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { row };
  });

export const addBulkSignatures = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      document_ids: z.array(z.string().uuid()).min(1).max(100),
      signer_name: z.string().min(1).max(160),
      signer_email: z.string().email().max(200).optional().nullable(),
      signer_role: z.string().max(120).optional().nullable(),
      signature_type: z.enum(["typed", "drawn", "uploaded"]).default("typed"),
      signature_data: z.string().min(1),
      notes: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;
    // Fetch current version per doc
    const { data: docs, error: dErr } = await supabase
      .from("documents")
      .select("id,version")
      .in("id", data.document_ids);
    if (dErr) throw new Error(dErr.message);
    const rows = (docs ?? []).map((d) => ({
      document_id: d.id,
      version: d.version ?? 1,
      signer_user_id: userId,
      signer_name: data.signer_name,
      signer_email: data.signer_email ?? null,
      signer_role: data.signer_role ?? null,
      signature_type: data.signature_type,
      signature_data: data.signature_data,
      notes: data.notes ?? null,
      status: "signed",
      created_by: userId,
    }));
    if (rows.length === 0) return { count: 0 };
    const { error } = await supabase.from("document_signatures").insert(rows);
    if (error) throw new Error(error.message);
    return { count: rows.length };
  });

// ---------- Retention ----------
export const getRetention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ document_id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("document_retention")
      .select("*")
      .eq("document_id", data.document_id)
      .maybeSingle();
    return { row: row ?? null };
  });

export const upsertRetention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      document_id: z.string().uuid(),
      retention_months: z.number().int().min(1).max(600),
      alert_days_before: z.number().int().min(0).max(365).default(30),
      watermark_text: z.string().max(120).optional().nullable(),
      notes: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const expiry = new Date();
    expiry.setMonth(expiry.getMonth() + data.retention_months);
    const payload = {
      document_id: data.document_id,
      retention_months: data.retention_months,
      alert_days_before: data.alert_days_before,
      watermark_text: data.watermark_text ?? null,
      notes: data.notes ?? null,
      expiry_date: expiry.toISOString().slice(0, 10),
      created_by: context.userId,
    };
    const { data: row, error } = await context.supabase
      .from("document_retention")
      .upsert(payload, { onConflict: "document_id" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { row };
  });

// ---------- OCR ----------
export const getOcr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ document_id: z.string().uuid(), version: z.number().int().min(1).default(1) }).parse)
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("document_ocr")
      .select("*")
      .eq("document_id", data.document_id)
      .eq("version", data.version)
      .maybeSingle();
    return { row: row ?? null };
  });

export const runOcr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      document_id: z.string().uuid(),
      version: z.number().int().min(1).default(1),
      file_path: z.string().min(1),
      bucket: z.string().default("documents"),
      mime: z.string().optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("AI gateway not configured.");

    // Mark processing.
    await context.supabase
      .from("document_ocr")
      .upsert(
        { document_id: data.document_id, version: data.version, status: "processing", error_message: null },
        { onConflict: "document_id,version" },
      );

    try {
      // Resolve storage path from either a raw path or a full URL.
      let storagePath = data.file_path;
      const marker = `/object/public/${data.bucket}/`;
      const signMarker = `/object/sign/${data.bucket}/`;
      if (storagePath.includes(marker)) storagePath = decodeURIComponent(storagePath.split(marker)[1].split("?")[0]);
      else if (storagePath.includes(signMarker)) storagePath = decodeURIComponent(storagePath.split(signMarker)[1].split("?")[0]);

      const { data: blob, error: dlErr } = await context.supabase.storage.from(data.bucket).download(storagePath);
      if (dlErr || !blob) throw new Error(dlErr?.message ?? "Download failed");
      const buf = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
      const b64 = btoa(binary);
      const mime = data.mime || blob.type || "image/png";
      const dataUrl = `data:${mime};base64,${b64}`;

      const prompt = `You are an OCR + document analyzer. Extract ALL readable text verbatim, then produce a JSON object with keys: "text" (full extracted text), "summary" (3-5 sentence summary), "tags" (array of 3-8 short topical tags), "language" (ISO code), "confidence" (0-1). Return ONLY valid JSON.`;

      const res = await fetch(GATEWAY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: OCR_MODEL,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: dataUrl } },
              ],
            },
          ],
          response_format: { type: "json_object" },
        }),
      });

      if (res.status === 429) throw new Error("AI gateway rate limited. Try later.");
      if (res.status === 402) throw new Error("AI credits exhausted.");
      if (!res.ok) throw new Error(`AI gateway error ${res.status}`);

      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const raw = json.choices?.[0]?.message?.content ?? "{}";
      let parsed: any = {};
      try { parsed = JSON.parse(raw); } catch { parsed = { text: raw }; }

      const { data: row, error } = await context.supabase
        .from("document_ocr")
        .upsert(
          {
            document_id: data.document_id,
            version: data.version,
            status: "completed",
            ocr_text: parsed.text ?? null,
            ai_summary: parsed.summary ?? null,
            ai_tags: Array.isArray(parsed.tags) ? parsed.tags : null,
            language: parsed.language ?? "en",
            confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
            processed_at: new Date().toISOString(),
            error_message: null,
          },
          { onConflict: "document_id,version" },
        )
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { row };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await context.supabase
        .from("document_ocr")
        .upsert(
          { document_id: data.document_id, version: data.version, status: "failed", error_message: msg },
          { onConflict: "document_id,version" },
        );
      throw new Error(msg);
    }
  });
