import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function assertCanInvite(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  const roles = (data ?? []).map((r) => r.role);
  if (!roles.some((r) => ["super_admin", "admin", "purchase_manager"].includes(r))) {
    throw new Error("Forbidden: admin or purchase manager only");
  }
}

const inviteSchema = z.object({
  vendor_id: z.string().uuid(),
  email: z.string().email(),
  full_name: z.string().min(1).max(120),
  password: z.string().min(8).max(120),
  role: z.enum(["owner", "staff"]).default("staff"),
});

export const inviteVendorUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => inviteSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertCanInvite(context.userId);

    // Verify vendor exists
    const { data: vendor, error: vErr } = await supabaseAdmin
      .from("vendors").select("id, name").eq("id", data.vendor_id).maybeSingle();
    if (vErr) throw new Error(vErr.message);
    if (!vendor) throw new Error("Vendor not found");

    // Try to find existing user by email
    let userId: string | null = null;
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = list?.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
    if (existing) {
      userId = existing.id;
    } else {
      const { data: created, error: cErr } = await supabaseAdmin.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.full_name },
      });
      if (cErr) throw new Error(cErr.message);
      userId = created.user!.id;
    }

    // Profile update
    await supabaseAdmin.from("profiles").update({
      full_name: data.full_name,
    }).eq("id", userId);

    // Ensure vendor role assigned, remove default employee role
    await supabaseAdmin.from("user_roles").delete().eq("user_id", userId).eq("role", "employee");
    const { error: rErr } = await supabaseAdmin.from("user_roles")
      .upsert({ user_id: userId, role: "vendor" }, { onConflict: "user_id,role" });
    if (rErr) throw new Error(rErr.message);

    // Link to vendor (user_id is UNIQUE → upsert by user_id)
    const { error: linkErr } = await supabaseAdmin.from("vendor_users").upsert({
      user_id: userId,
      vendor_id: data.vendor_id,
      role: data.role,
      is_active: true,
      invited_by: context.userId,
    }, { onConflict: "user_id" });
    if (linkErr) throw new Error(linkErr.message);

    return { ok: true, userId, vendor: vendor.name };
  });

const revokeSchema = z.object({ vendor_user_id: z.string().uuid() });

export const revokeVendorUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => revokeSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertCanInvite(context.userId);
    const { error } = await supabaseAdmin.from("vendor_users")
      .update({ is_active: false }).eq("id", data.vendor_user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const listSchema = z.object({ vendor_id: z.string().uuid() }).optional();

export const listVendorUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => listSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertCanInvite(context.userId);
    let q = supabaseAdmin
      .from("vendor_users")
      .select("id, user_id, vendor_id, role, is_active, created_at, vendors(name)")
      .order("created_at", { ascending: false });
    if (data?.vendor_id) q = q.eq("vendor_id", data.vendor_id);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const userIds = Array.from(new Set((rows ?? []).map((r: any) => r.user_id)));
    let profiles: Record<string, { full_name: string | null; email: string | null }> = {};
    if (userIds.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles").select("id, full_name, email").in("id", userIds);
      profiles = Object.fromEntries((profs ?? []).map((p: any) => [p.id, { full_name: p.full_name, email: p.email }]));
    }
    return { rows: (rows ?? []).map((r: any) => ({ ...r, profile: profiles[r.user_id] ?? null })) };
  });
