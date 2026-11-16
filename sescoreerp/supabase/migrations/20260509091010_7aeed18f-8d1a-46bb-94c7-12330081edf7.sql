
-- =========================
-- Chat: enums, tables
-- =========================
CREATE TYPE public.chat_conversation_type AS ENUM ('direct','group');
CREATE TYPE public.chat_member_role AS ENUM ('owner','admin','member');
CREATE TYPE public.chat_message_kind AS ENUM ('text','image','voice','system');

CREATE TABLE public.chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.chat_conversation_type NOT NULL,
  name TEXT,
  avatar_url TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_chat_conv_last_msg ON public.chat_conversations (last_message_at DESC);

CREATE TABLE public.chat_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role public.chat_member_role NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  muted BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (conversation_id, user_id)
);
CREATE INDEX idx_chat_members_user ON public.chat_members (user_id);
CREATE INDEX idx_chat_members_conv ON public.chat_members (conversation_id);

CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  kind public.chat_message_kind NOT NULL DEFAULT 'text',
  body TEXT,
  attachment_path TEXT,
  attachment_mime TEXT,
  attachment_duration_ms INTEGER,
  reply_to_id UUID REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_chat_messages_conv_created ON public.chat_messages (conversation_id, created_at DESC);

-- =========================
-- Helper functions (security definer to dodge RLS recursion)
-- =========================
CREATE OR REPLACE FUNCTION public.is_chat_member(_user_id UUID, _conv_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_members
    WHERE conversation_id = _conv_id AND user_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_chat_admin(_user_id UUID, _conv_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_members
    WHERE conversation_id = _conv_id AND user_id = _user_id AND role IN ('owner','admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin');
$$;

-- =========================
-- Enable RLS
-- =========================
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Conversations
CREATE POLICY "View conversations: members or super admin"
  ON public.chat_conversations FOR SELECT
  USING (public.is_chat_member(auth.uid(), id) OR public.is_super_admin(auth.uid()));

CREATE POLICY "Create direct chat: any signed-in"
  ON public.chat_conversations FOR INSERT
  WITH CHECK (
    auth.uid() = created_by
    AND (
      type = 'direct'
      OR (type = 'group' AND public.has_any_role(auth.uid(),
        ARRAY['super_admin','admin','hr','accounts']::public.app_role[]))
    )
  );

CREATE POLICY "Update conversation: chat admins or super admin"
  ON public.chat_conversations FOR UPDATE
  USING (public.is_chat_admin(auth.uid(), id) OR public.is_super_admin(auth.uid()));

CREATE POLICY "Delete conversation: super admin"
  ON public.chat_conversations FOR DELETE
  USING (public.is_super_admin(auth.uid()));

-- Members
CREATE POLICY "View members: same conv members or super admin"
  ON public.chat_members FOR SELECT
  USING (public.is_chat_member(auth.uid(), conversation_id) OR public.is_super_admin(auth.uid()));

CREATE POLICY "Add members: chat admins, super admin, or self-add by creator"
  ON public.chat_members FOR INSERT
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR public.is_chat_admin(auth.uid(), conversation_id)
    OR EXISTS (
      SELECT 1 FROM public.chat_conversations c
      WHERE c.id = conversation_id AND c.created_by = auth.uid()
    )
  );

CREATE POLICY "Update own member row"
  ON public.chat_members FOR UPDATE
  USING (user_id = auth.uid() OR public.is_chat_admin(auth.uid(), conversation_id) OR public.is_super_admin(auth.uid()));

CREATE POLICY "Remove members: chat admins, super admin, or self"
  ON public.chat_members FOR DELETE
  USING (
    user_id = auth.uid()
    OR public.is_chat_admin(auth.uid(), conversation_id)
    OR public.is_super_admin(auth.uid())
  );

-- Messages
CREATE POLICY "View messages: members or super admin"
  ON public.chat_messages FOR SELECT
  USING (public.is_chat_member(auth.uid(), conversation_id) OR public.is_super_admin(auth.uid()));

CREATE POLICY "Send message: any conv member"
  ON public.chat_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_chat_member(auth.uid(), conversation_id)
  );

CREATE POLICY "Edit own message within 15 min, or super admin"
  ON public.chat_messages FOR UPDATE
  USING (
    public.is_super_admin(auth.uid())
    OR (sender_id = auth.uid() AND created_at > now() - interval '15 minutes')
  );

CREATE POLICY "Delete own message, or super admin"
  ON public.chat_messages FOR DELETE
  USING (sender_id = auth.uid() OR public.is_super_admin(auth.uid()));

-- =========================
-- Bump conversation last_message_at on new msg
-- =========================
CREATE OR REPLACE FUNCTION public.bump_chat_conversation_last_msg()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.chat_conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_chat_msg_bump
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_chat_conversation_last_msg();

-- =========================
-- Realtime
-- =========================
ALTER TABLE public.chat_conversations REPLICA IDENTITY FULL;
ALTER TABLE public.chat_members REPLICA IDENTITY FULL;
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;

-- =========================
-- Storage bucket for chat media
-- =========================
INSERT INTO storage.buckets (id, name, public) VALUES ('chat-media','chat-media', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Chat media read: members or super admin"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND (
      public.is_super_admin(auth.uid())
      OR public.is_chat_member(auth.uid(), ((storage.foldername(name))[1])::uuid)
    )
  );

CREATE POLICY "Chat media upload: members"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-media'
    AND public.is_chat_member(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "Chat media delete: super admin"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'chat-media' AND public.is_super_admin(auth.uid()));
