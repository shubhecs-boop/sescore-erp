import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const ROLES = [
  "super_admin", "admin", "director", "tender_manager",
  "project_manager", "purchase_manager", "accounts", "hr",
  "store_keeper", "site_engineer", "employee", "vendor", "client",
] as const;

/** Indian mobile → E.164 (+91…). Returns null when it is not a usable mobile number. */
export function toE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return `+91${d}`;
  if (d.length === 12 && d.startsWith("91")) return `+${d}`;
  if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
  return phone.startsWith("+") && d.length >= 11 ? `+${d}` : null;
}

const createSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(1).max(120),
  role: z.enum(ROLES),
  designation: z.string().max(120).optional().nullable(),
  department: z.string().max(120).optional().nullable(),
  employee_code: z.string().max(60).optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
});

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  const roles = (data ?? []).map((r) => r.role);
  if (!roles.includes("super_admin") && !roles.includes("admin")) {
    throw new Error("Forbidden: admin only");
  }
}

export const createUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => createSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    // New staff join the creating admin's company. handle_new_user reads it from
    // app_metadata (service-role only) so colleagues can see each other's profiles.
    const { data: adminProfile } = await supabaseAdmin
      .from("profiles").select("company_id").eq("id", context.userId).maybeSingle();
    const companyId = adminProfile?.company_id ?? null;

    // Phone goes on the auth user too so the employee can sign in with mobile OTP.
    const phone = toE164(data.phone);
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      ...(phone ? { phone, phone_confirm: true } : {}),
      user_metadata: { full_name: data.full_name, employee_code: data.employee_code ?? null },
      ...(companyId ? { app_metadata: { company_id: companyId } } : {}),
    });
    if (createErr) throw new Error(createErr.message);
    const newUserId = created.user!.id;

    // Update profile fields (handle_new_user trigger creates row)
    await supabaseAdmin.from("profiles").update({
      full_name: data.full_name,
      designation: data.designation ?? null,
      department: data.department ?? null,
      employee_code: data.employee_code ?? null,
      phone: data.phone ?? null,
    }).eq("id", newUserId);

    // Supabase Auth writes app_metadata after the user row is inserted, so handle_new_user
    // still creates the profile without a company. Set it here as the calling admin: the
    // prevent_profile_tenant_change guard rejects the service role (it has no auth.uid()).
    if (companyId) {
      const { error: companyErr } = await context.supabase
        .from("profiles").update({ company_id: companyId })
        .eq("id", newUserId).is("company_id", null);
      if (companyErr) console.error(`[createUserAccount] could not attach ${newUserId} to company: ${companyErr.message}`);
    }

    // Replace default 'employee' role with chosen role
    if (data.role !== "employee") {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", newUserId).eq("role", "employee");
      await supabaseAdmin.from("user_roles").insert({ user_id: newUserId, role: data.role });
    }

    return { ok: true, userId: newUserId };
  });

const deleteSchema = z.object({ userId: z.string().uuid() });

export const deleteUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => deleteSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    if (data.userId === context.userId) throw new Error("You can't delete your own account");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const resetSchema = z.object({ email: z.string().email(), redirectTo: z.string().url() });

export const sendPasswordResetForUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => resetSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
      options: { redirectTo: data.redirectTo },
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
