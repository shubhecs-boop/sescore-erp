// Office chat — conversation creation runs server-side because the RLS policy on
// chat_members checks chat_conversations, which the creator cannot yet SELECT
// (not a member until the first member row exists). Service role sidesteps that
// while re-applying the same business rules as the policies.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GROUP_CREATORS = ["super_admin", "admin", "hr", "accounts"];

export const createChatConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      type: z.enum(["direct", "group"]),
      name: z.string().max(120).optional().nullable(),
      member_ids: z.array(z.string().uuid()).min(1).max(100),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const me = context.userId;
    const others = Array.from(new Set(data.member_ids.filter((id) => id !== me)));
    if (others.length === 0) throw new Error("Pick at least one other person.");

    if (data.type === "group") {
      const { data: roles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", me);
      const ok = (roles ?? []).some((r) => GROUP_CREATORS.includes(String(r.role)));
      if (!ok) throw new Error("Only admins, HR or accounts can create group chats.");
      if (!data.name?.trim()) throw new Error("Group name required.");
    }

    // Direct chat: reuse an existing 1:1 conversation between the two users.
    if (data.type === "direct") {
      const other = others[0];
      const { data: mine } = await supabaseAdmin.from("chat_members").select("conversation_id").eq("user_id", me);
      const myIds = (mine ?? []).map((r) => r.conversation_id);
      if (myIds.length) {
        const { data: shared } = await supabaseAdmin
          .from("chat_members")
          .select("conversation_id, chat_conversations!inner(type)")
          .eq("user_id", other)
          .in("conversation_id", myIds);
        const dm = (shared ?? []).find((r: any) => r.chat_conversations?.type === "direct");
        if (dm) return { id: dm.conversation_id, existed: true };
      }
    }

    const { data: conv, error } = await supabaseAdmin
      .from("chat_conversations")
      .insert({ type: data.type, name: data.type === "group" ? data.name!.trim() : null, created_by: me })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const rows = [
      { conversation_id: conv.id, user_id: me, role: "owner" as const },
      ...others.map((uid) => ({ conversation_id: conv.id, user_id: uid, role: "member" as const })),
    ];
    const { error: mErr } = await supabaseAdmin.from("chat_members").insert(rows);
    if (mErr) {
      await supabaseAdmin.from("chat_conversations").delete().eq("id", conv.id);
      throw new Error(mErr.message);
    }
    return { id: conv.id as string, existed: false };
  });
