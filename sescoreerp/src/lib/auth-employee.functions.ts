// Employee-ID sign-in: maps an employee code to the auth identity (email + mobile) so the
// login page can run password or mobile-OTP sign-in. Public (pre-auth) but rate limited.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { toE164 } from "@/lib/admin-users.functions";

const mask = (s: string | null) => (s ? s.replace(/^(\+\d{2})(\d+)(\d{4})$/, (_m, a, b, c) => `${a} ${"•".repeat(Math.max(0, b.length))} ${c}`) : null);

export const resolveEmployeeLogin = createServerFn({ method: "POST" })
  .inputValidator(z.object({ employee_code: z.string().trim().min(2).max(40) }).parse)
  .handler(async ({ data }) => {
    const { data: ok } = await supabaseAdmin.rpc("rl_check", { _bucket: "auth.resolve_emp", _key: data.employee_code.toLowerCase(), _max: 10, _window_seconds: 300 });
    if (ok === false) throw new Error("Too many attempts — try again in a few minutes.");

    const { data: emp } = await supabaseAdmin
      .from("employees").select("id,user_id,email,phone,full_name,employment_status")
      .ilike("employee_code", data.employee_code).maybeSingle();
    if (!emp) throw new Error("Employee ID not found. Check the ID on your ID card / offer letter.");
    if (!emp.user_id) throw new Error("No login has been created for this Employee ID yet. Please ask HR / admin.");

    const { data: au } = await supabaseAdmin.auth.admin.getUserById(emp.user_id);
    const user = au?.user;
    if (!user?.email) throw new Error("Login record is incomplete — ask HR / admin to recreate it.");

    // Keep the auth phone in sync with HR records so OTP can be sent.
    const phone = toE164(emp.phone);
    if (phone && user.phone !== phone.replace("+", "") && user.phone !== phone) {
      await supabaseAdmin.auth.admin.updateUserById(emp.user_id, { phone, phone_confirm: true }).catch(() => {});
    }
    return {
      email: user.email,
      phone,                          // used for signInWithOtp on the client
      phone_masked: mask(phone),
      name: emp.full_name,
    };
  });
