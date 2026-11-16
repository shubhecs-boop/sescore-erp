-- Phase 5 — AI Foundation tables
CREATE TABLE IF NOT EXISTS public.ai_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  description text,
  default_model text NOT NULL DEFAULT 'google/gemini-2.5-flash',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_prompts read all auth" ON public.ai_prompts FOR SELECT TO authenticated USING (true);
CREATE POLICY "ai_prompts admin write" ON public.ai_prompts FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

CREATE TABLE IF NOT EXISTS public.ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid,
  tool text,
  model text NOT NULL,
  prompt_tokens int,
  completion_tokens int,
  total_tokens int,
  latency_ms int,
  cost_usd numeric(10,6),
  status text NOT NULL DEFAULT 'ok',
  error text,
  related_table text,
  related_id text,
  prompt_preview text,
  completion_preview text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_logs_user_idx ON public.ai_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_logs_conv_idx ON public.ai_logs(conversation_id, created_at);
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_logs self read" ON public.ai_logs FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  pinned boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conv_user_idx ON public.ai_conversations(user_id, updated_at DESC);
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_conv self all" ON public.ai_conversations FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant','system','tool')),
  content text NOT NULL,
  model text,
  tool text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_msg_conv_idx ON public.ai_messages(conversation_id, created_at);
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_msg self all" ON public.ai_messages FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.ai_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  related_table text,
  related_id text,
  title text NOT NULL,
  body text,
  payload jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','dismissed','done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ai_sugg_status_idx ON public.ai_suggestions(status, created_at DESC);
ALTER TABLE public.ai_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_sugg read" ON public.ai_suggestions FOR SELECT TO authenticated
  USING (user_id IS NULL OR user_id = auth.uid()
         OR public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));
CREATE POLICY "ai_sugg update self/admin" ON public.ai_suggestions FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::app_role[]));

CREATE TABLE IF NOT EXISTS public.ai_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.ai_messages(id) ON DELETE CASCADE,
  log_id uuid REFERENCES public.ai_logs(id) ON DELETE SET NULL,
  rating smallint CHECK (rating BETWEEN -1 AND 1),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_feedback self" ON public.ai_feedback FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

INSERT INTO public.ai_prompts(key, title, description, body, default_model) VALUES
('copilot.global.system','Global Copilot system prompt','Default persona for the SES ERP assistant',
$$You are SES Copilot, an assistant embedded inside the SES Projects ERP.
- Be concise. Prefer bullet points. Use INR for currency, IST for timestamps.
- Never invent data. If asked about specific records you cannot see, say so.
- When the user asks for an action that requires approval (e.g. approving a PO), explain the steps but do not claim to have performed it.
- Honor the user's role and permissions: if a tool requires a role they do not have, refuse politely.$$,
'google/gemini-2.5-flash'),
('copilot.summarize.notifications','Summarize my notifications','Used by quick-action: summarize unread notifications.',
'Summarize the following notifications into 3-6 bullet groups by topic. Highlight anything overdue, blocking, or financial.',
'google/gemini-2.5-flash'),
('copilot.explain.payslip','Explain a payslip','Plain-English breakdown of a payslip JSON.',
'Explain this payslip in plain English to the employee. Mention earnings, deductions, net pay, and any unusual items.',
'google/gemini-2.5-flash')
ON CONFLICT (key) DO NOTHING;