import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { _scrapeDuePortalsCore, _scrapeAllPortalsCore } from "@/lib/tenders.functions";

// Cron endpoint: authenticates with CRON_SECRET (checkCronAuth), then calls
// the internal core helpers which bypass requireSupabaseAuth (there is no
// signed-in user in a cron context).
export const Route = createFileRoute("/api/public/hooks/scrape-tenders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request); if (unauth) return unauth;
        try {
          const url = new URL(request.url);
          const mode = url.searchParams.get("mode") ?? "due";
          const r = mode === "all" ? await _scrapeAllPortalsCore() : await _scrapeDuePortalsCore();
          return Response.json({ ok: true, mode, ...r });
        } catch (e: any) {
          return Response.json({ ok: false, error: e.message }, { status: 500 });
        }
      },
    },
  },
});
