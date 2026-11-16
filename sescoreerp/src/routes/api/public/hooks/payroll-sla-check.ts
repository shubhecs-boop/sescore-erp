import { createFileRoute } from "@tanstack/react-router";
import { checkCronAuth } from "@/lib/cron-auth";
import { runPayrollSlaCheck } from "@/lib/payroll-sla.functions";

export const Route = createFileRoute("/api/public/hooks/payroll-sla-check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const unauth = checkCronAuth(request); if (unauth) return unauth;
        try {
          const r = await runPayrollSlaCheck();
          return Response.json(r);
        } catch (e: any) {
          return Response.json({ ok: false, error: e.message }, { status: 500 });
        }
      },
    },
  },
});
