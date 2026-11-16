// Phase 5 — AI Copilot server functions backed by Lovable AI Gateway.
// All calls go through `requireSupabaseAuth`, are rate-limited (rl_check),
// and write an ai_logs row + an audit row via log_app_action.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logAppAction } from "@/lib/rbac-server";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-2.5-flash-lite";
const ALLOWED_MODELS = new Set([
  "google/gemini-2.5-flash",
  "google/gemini-2.5-flash-lite",
  "google/gemini-2.5-pro",
  "google/gemini-3-flash-preview",
  "openai/gpt-5-mini",
  "openai/gpt-5-nano",
]);

// -----------------------------------------------------------------------------
// Conversations CRUD
// -----------------------------------------------------------------------------
export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("ai_conversations")
      .select("id,title,pinned,archived,created_at,updated_at")
      .eq("archived", false)
      .order("pinned", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return { rows: data ?? [] };
  });

export const getConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const [{ data: conv }, { data: msgs }] = await Promise.all([
      context.supabase.from("ai_conversations").select("*").eq("id", data.id).maybeSingle(),
      context.supabase
        .from("ai_messages")
        .select("id,role,content,model,tool,created_at")
        .eq("conversation_id", data.id)
        .order("created_at", { ascending: true }),
    ]);
    return { conversation: conv ?? null, messages: msgs ?? [] };
  });

export const renameConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), title: z.string().min(1).max(120) }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("ai_conversations")
      .update({ title: data.title, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("ai_conversations").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -----------------------------------------------------------------------------
// Send message — calls Lovable AI Gateway
// -----------------------------------------------------------------------------
export const sendCopilotMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      conversation_id: z.string().uuid().nullable().optional(),
      message: z.string().min(1).max(8000),
      model: z.string().max(80).optional(),
      tool: z.string().max(80).optional(),
      related_table: z.string().max(80).optional(),
      related_id: z.string().max(80).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;

    // Rate limit: 30 calls / 5 min per user.
    const { data: ok, error: rlErr } = await supabaseAdmin.rpc("rl_check", {
      _bucket: "ai.copilot",
      _key: userId,
      _max: 30,
      _window_seconds: 300,
    });
    if (rlErr) throw new Error(rlErr.message);
    if (!ok) throw new Response("Rate limit: max 30 messages / 5 minutes.", { status: 429 });

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY is not configured.");

    const model = data.model && ALLOWED_MODELS.has(data.model) ? data.model : DEFAULT_MODEL;

    // Ensure conversation exists.
    let convId = data.conversation_id ?? null;
    if (!convId) {
      const title = data.message.slice(0, 60);
      const { data: created, error } = await supabase
        .from("ai_conversations")
        .insert({ user_id: userId, title })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      convId = created.id;
    }

    // Load system prompt + recent history (last 12 messages).
    const [{ data: sys }, { data: history }] = await Promise.all([
      supabaseAdmin
        .from("ai_prompts")
        .select("body")
        .eq("key", data.tool ?? "copilot.global.system")
        .eq("active", true)
        .maybeSingle(),
      supabase
        .from("ai_messages")
        .select("role,content")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    const systemBody = sys?.body
      ?? "You are SES Copilot, an assistant inside the SES Projects ERP. Be concise.";

    const messages = [
      { role: "system", content: systemBody },
      ...((history ?? []).reverse().map((m) => ({ role: m.role, content: m.content }))),
      { role: "user", content: data.message },
    ];

    // Persist user message immediately.
    await supabase.from("ai_messages").insert({
      conversation_id: convId,
      user_id: userId,
      role: "user",
      content: data.message,
      tool: data.tool ?? null,
    });

    const startedAt = Date.now();
    let assistant = "";
    let promptTokens: number | null = null;
    let completionTokens: number | null = null;
    let totalTokens: number | null = null;
    let status: "ok" | "error" | "rate_limited" = "ok";
    let errMsg: string | null = null;

    try {
      const res = await fetch(GATEWAY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, messages, stream: false }),
      });

      if (res.status === 429) {
        status = "rate_limited";
        errMsg = "Upstream rate limit (gateway).";
        throw new Response("AI gateway rate limit. Try again shortly.", { status: 429 });
      }
      if (res.status === 402) {
        status = "error";
        errMsg = "Workspace AI credits exhausted.";
        throw new Response("AI credits exhausted. Top up to continue.", { status: 402 });
      }
      if (!res.ok) {
        status = "error";
        errMsg = `Gateway ${res.status}`;
        throw new Error(`AI gateway error: ${res.status}`);
      }
      const json = await res.json() as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      assistant = json.choices?.[0]?.message?.content ?? "";
      promptTokens = json.usage?.prompt_tokens ?? null;
      completionTokens = json.usage?.completion_tokens ?? null;
      totalTokens = json.usage?.total_tokens ?? null;
    } catch (e) {
      status = status === "ok" ? "error" : status;
      errMsg = errMsg ?? (e instanceof Error ? e.message : String(e));
      // Still log + rethrow.
      const latency = Date.now() - startedAt;
      await supabaseAdmin.from("ai_logs").insert({
        user_id: userId,
        conversation_id: convId,
        tool: data.tool ?? null,
        model,
        latency_ms: latency,
        status,
        error: errMsg,
        related_table: data.related_table ?? null,
        related_id: data.related_id ?? null,
        prompt_preview: data.message.slice(0, 500),
      });
      throw e;
    }

    const latency = Date.now() - startedAt;

    // Persist assistant message + log + audit.
    const [{ data: assistantMsg }] = await Promise.all([
      supabase
        .from("ai_messages")
        .insert({
          conversation_id: convId,
          user_id: userId,
          role: "assistant",
          content: assistant,
          model,
          tool: data.tool ?? null,
        })
        .select("id")
        .single(),
      supabase
        .from("ai_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", convId),
    ]);

    const { data: logRow } = await supabaseAdmin
      .from("ai_logs")
      .insert({
        user_id: userId,
        conversation_id: convId,
        tool: data.tool ?? null,
        model,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens,
        latency_ms: latency,
        status,
        related_table: data.related_table ?? null,
        related_id: data.related_id ?? null,
        prompt_preview: data.message.slice(0, 500),
        completion_preview: assistant.slice(0, 500),
      })
      .select("id")
      .single();

    await logAppAction(supabase, {
      action: "ai.copilot.call",
      entityType: "ai_conversations",
      entityId: convId,
      details: { model, tool: data.tool ?? null, total_tokens: totalTokens, latency_ms: latency },
    });

    return {
      conversation_id: convId,
      message_id: assistantMsg?.id ?? null,
      log_id: logRow?.id ?? null,
      content: assistant,
      model,
      usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: totalTokens },
      latency_ms: latency,
    };
  });

// -----------------------------------------------------------------------------
// Feedback
// -----------------------------------------------------------------------------
export const recordCopilotFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      message_id: z.string().uuid(),
      log_id: z.string().uuid().nullable().optional(),
      rating: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
      comment: z.string().max(1000).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("ai_feedback").insert({
      user_id: context.userId,
      message_id: data.message_id,
      log_id: data.log_id ?? null,
      rating: data.rating,
      comment: data.comment ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listCopilotPrompts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("ai_prompts")
      .select("key,title,description,default_model")
      .eq("active", true)
      .order("title", { ascending: true });
    if (error) throw new Error(error.message);
    return { rows: data ?? [] };
  });
