import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const roles = (data ?? []).map((r) => r.role);
  if (!roles.includes("super_admin") && !roles.includes("admin")) {
    throw new Error("Forbidden: admin only");
  }
}

export const seedDemoAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    // Refuse to seed shared/published demo credentials on production hosts.
    if (process.env.ALLOW_DEMO_SEED !== "true") {
      throw new Error("Demo seeding is disabled. Set ALLOW_DEMO_SEED=true on non-production environments to enable.");
    }
    const results: { email: string; status: "created" | "reset" | "error"; error?: string }[] = [];
    const { data: adminProfile } = await supabaseAdmin
      .from("profiles").select("company_id").eq("id", context.userId).maybeSingle();
    const companyId = adminProfile?.company_id ?? null;

    for (const acc of DEMO_ACCOUNTS) {
      try {
        // Find existing user via admin listUsers (filter by email)
        const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
        if (listErr) throw new Error(listErr.message);
        const existing = list.users.find((u) => u.email?.toLowerCase() === acc.email.toLowerCase());

        let userId: string;
        let status: "created" | "reset" = "created";

        if (existing) {
          userId = existing.id;
          status = "reset";
          // Reset password + ensure email is confirmed
          const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
            password: acc.password,
            email_confirm: true,
            user_metadata: { full_name: acc.full_name },
          });
          if (updErr) throw new Error(updErr.message);
        } else {
          const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
            email: acc.email,
            password: acc.password,
            email_confirm: true,
            user_metadata: { full_name: acc.full_name },
            ...(companyId ? { app_metadata: { company_id: companyId } } : {}),
          });
          if (createErr) throw new Error(createErr.message);
          userId = created.user!.id;
        }

        // Profile
        await supabaseAdmin.from("profiles").upsert({
          id: userId,
          email: acc.email,
          full_name: acc.full_name,
          designation: acc.designation,
          department: acc.department,
        }, { onConflict: "id" });

        // Roles: replace with the demo role only
        await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
        await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: acc.role });

        results.push({ email: acc.email, status });
      } catch (e: any) {
        results.push({ email: acc.email, status: "error", error: e.message });
      }
    }

    return { ok: true, results };
  });
