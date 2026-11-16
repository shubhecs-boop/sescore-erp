import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { createClient } from "@supabase/supabase-js";

/**
 * Cron-triggered: refresh analytics materialized views and run anomaly detection.
 * Schedule via pg_cron nightly (or hourly for fresher KPIs).
 */
export const Route = createFileRoute("/api/public/hooks/analytics-refresh")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request); if (unauth) return unauth;
        try {
          const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: refresh, error: e1 } = await sb.rpc("refresh_analytics_views");
          if (e1) throw e1;
          const { data: detected, error: e2 } = await sb.rpc("detect_analytics_anomalies");
          if (e2) throw e2;
          return Response.json({ ok: true, refresh, detected });
        } catch (e: any) {
          return Response.json({ ok: false, error: e?.message ?? String(e) }, { status: 500 });
        }
      },
    },
  },
});
