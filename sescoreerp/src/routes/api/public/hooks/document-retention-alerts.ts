import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { createClient } from "@supabase/supabase-js";

export const Route = createFileRoute("/api/public/hooks/document-retention-alerts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request);
        if (unauth) return unauth;
        try {
          const url = process.env.SUPABASE_URL!;
          const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
          const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
          const { data, error } = await sb.rpc("scan_document_retention_expiry");
          if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
          return Response.json({ ok: true, result: data });
        } catch (e: any) {
          return Response.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
        }
      },
    },
  },
});
