import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { createClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { TEMPLATES } from "@/lib/email-templates/registry";
import { escapeHtml } from "@/lib/html-escape";

/**
 * Drains the notification_queue. Called by pg_cron every minute.
 * - inapp: row already exists (notify_users wrote it); just mark sent.
 * - email: render template + POST to Resend if RESEND_API_KEY is set.
 * - push/sms/whatsapp: stub — mark failed with provider='unconfigured'.
 */
export const Route = createFileRoute("/api/public/hooks/notification-drain")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request); if (unauth) return unauth;
        try {
          const sb = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );

          const { data: jobs, error } = await sb.rpc("claim_pending_notifications", {
            _limit: 25,
            _worker: "cron",
          });
          if (error) throw error;

          let sent = 0;
          let failed = 0;
          const resendKey = process.env.RESEND_API_KEY;

          for (const j of jobs ?? []) {
            try {
              if (j.channel === "inapp") {
                await sb.rpc("mark_notification_sent", {
                  _queue_id: j.id,
                  _provider: "inapp",
                  _provider_message_id: null,
                });
                sent++;
                continue;
              }

              if (j.channel === "email") {
                const to = (j.payload as any)?.email as string | undefined;
                if (!to) throw new Error("missing recipient email");
                if (!resendKey) {
                  await sb.rpc("mark_notification_failed", {
                    _queue_id: j.id,
                    _error: "RESEND_API_KEY not configured",
                  });
                  failed++;
                  continue;
                }

                const tpl = j.template ? TEMPLATES[j.template] : null;
                let subject = j.subject ?? "Notification";
                // Escape any HTML in the fallback path — j.body/j.subject can contain
                // user-supplied free text (leave reasons, ticket bodies, comments) and
                // must never be interpolated raw into an outbound email.
                let html = `<p>${escapeHtml(j.body ?? "")}</p>`;
                if (tpl) {
                  const data = { title: j.subject, body: j.body, link: j.link, ...(j.payload || {}) };
                  subject = typeof tpl.subject === "function" ? tpl.subject(data) : tpl.subject;
                  html = renderToStaticMarkup(React.createElement(tpl.component, data));
                }

                const r = await fetch("https://api.resend.com/emails", {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${resendKey}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    from: process.env.RESEND_FROM ?? "SES ERP <noreply@sescoreerp.com>",
                    to: [to],
                    subject,
                    html,
                  }),
                });
                if (!r.ok) throw new Error(`resend ${r.status}: ${await r.text()}`);
                const body = (await r.json()) as { id?: string };
                await sb.rpc("mark_notification_sent", {
                  _queue_id: j.id,
                  _provider: "resend",
                  _provider_message_id: body.id ?? null,
                });
                sent++;
                continue;
              }

              // push / sms / whatsapp not configured yet
              await sb.rpc("mark_notification_failed", {
                _queue_id: j.id,
                _error: `channel ${j.channel} not configured`,
              });
              failed++;
            } catch (e: any) {
              await sb.rpc("mark_notification_failed", {
                _queue_id: j.id,
                _error: e?.message ?? String(e),
              });
              failed++;
            }
          }

          return Response.json({ ok: true, claimed: jobs?.length ?? 0, sent, failed });
        } catch (e: any) {
          return Response.json({ ok: false, error: e?.message ?? String(e) }, { status: 500 });
        }
      },
    },
  },
});
