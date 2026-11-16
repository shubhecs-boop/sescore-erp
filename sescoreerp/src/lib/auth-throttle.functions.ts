import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

function adminClient() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * Public, anonymous-callable: check whether (email|ip) has tripped the
 * 10-fail-in-15-min login throttle. Called by the login form before submit.
 */
export const checkLoginThrottle = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase().slice(0, 320),
  }))
  .handler(async ({ data }) => {
    const ip = getRequestIP({ xForwardedFor: true }) ?? null;
    const supabase = adminClient();
    const { data: throttled } = await supabase.rpc("is_login_throttled", {
      _email: data.email,
      _ip: ip,
    });
    return { throttled: !!throttled };
  });

/**
 * Record a login attempt (success or failure) from the client. Anonymous
 * callable so it can fire even when the user is not signed in. The DB function
 * sanitises and stores the row.
 */
export const recordLoginAttempt = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; success: boolean; reason?: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase().slice(0, 320),
    success: !!input?.success,
    reason: input?.reason ? String(input.reason).slice(0, 200) : null,
  }))
  .handler(async ({ data }) => {
    const ip = getRequestIP({ xForwardedFor: true }) ?? null;
    const ua = getRequestHeader("user-agent") ?? null;
    const supabase = adminClient();
    await supabase.rpc("record_login_attempt", {
      _email: data.email,
      _ip: ip,
      _ua: ua,
      _success: data.success,
      _reason: data.reason,
    });
    return { ok: true };
  });
