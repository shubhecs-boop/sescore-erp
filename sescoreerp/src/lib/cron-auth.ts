/**
 * Shared bearer-token guard for public cron hook endpoints.
 * Configure CRON_SECRET in server secrets; callers must send
 *   Authorization: Bearer <CRON_SECRET>
 * If CRON_SECRET is unset the endpoint is closed (returns 401) — fail safe.
 */
import { timingSafeEqual } from "crypto";

export function checkCronAuth(request: Request): Response | null {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return new Response("CRON_SECRET not configured", { status: 401 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return new Response("Unauthorized", { status: 401 });
  }
  return null;
}
