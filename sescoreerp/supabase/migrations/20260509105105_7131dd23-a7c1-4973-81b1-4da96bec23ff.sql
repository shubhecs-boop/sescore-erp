-- 1) Extend app_role enum with vendor (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname='app_role' AND e.enumlabel='vendor')
  THEN
    ALTER TYPE public.app_role ADD VALUE 'vendor';
  END IF;
END$$;

-- 2) Per-role action overrides (allow/deny on top of the static matrix)
CREATE TABLE IF NOT EXISTS public.role_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role public.app_role NOT NULL,
  action text NOT NULL,
  allowed boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, action)
);

ALTER TABLE public.role_permission_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "perm_overrides_admin_all" ON public.role_permission_overrides;
CREATE POLICY "perm_overrides_admin_all"
ON public.role_permission_overrides
FOR ALL
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "perm_overrides_read_authenticated" ON public.role_permission_overrides;
CREATE POLICY "perm_overrides_read_authenticated"
ON public.role_permission_overrides
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_role_perm_overrides_role ON public.role_permission_overrides(role);