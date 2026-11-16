import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { createClient } from "@supabase/supabase-js";

/** Sweeps overdue workflow steps and marks them escalated. Cron every 10 min. */
export const Route = createFileRoute("/api/public/hooks/workflow-escalate")({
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
          const { data, error } = await sb.rpc("escalate_workflows");
          if (error) throw error;
          return Response.json({ ok: true, escalated: data ?? 0 });
        } catch (e: any) {
          return Response.json({ ok: false, error: e?.message ?? String(e) }, { status: 500 });
        }
      },
    },
  },
});
