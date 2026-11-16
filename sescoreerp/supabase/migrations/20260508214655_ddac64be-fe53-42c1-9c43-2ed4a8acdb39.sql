-- Attendance: selfies + accuracy
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS check_in_selfie_url text,
  ADD COLUMN IF NOT EXISTS check_out_selfie_url text,
  ADD COLUMN IF NOT EXISTS check_in_accuracy_m numeric,
  ADD COLUMN IF NOT EXISTS check_out_accuracy_m numeric,
  ADD COLUMN IF NOT EXISTS check_out_address text;

-- Unique attendance per employee per day
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'attendance_employee_date_uniq'
  ) THEN
    ALTER TABLE public.attendance
      ADD CONSTRAINT attendance_employee_date_uniq UNIQUE (employee_id, attendance_date);
  END IF;
END$$;

-- Profile last password change tracking
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_password_changed_at timestamptz;

-- Storage buckets
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('selfies', 'selfies', false)
ON CONFLICT (id) DO NOTHING;

-- Avatars policies (public read; user writes own folder)
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_user_insert" ON storage.objects;
CREATE POLICY "avatars_user_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "avatars_user_update" ON storage.objects;
CREATE POLICY "avatars_user_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "avatars_user_delete" ON storage.objects;
CREATE POLICY "avatars_user_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Selfies policies: user writes own folder, hr/admin can read all, user can read own
DROP POLICY IF EXISTS "selfies_user_insert" ON storage.objects;
CREATE POLICY "selfies_user_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'selfies' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "selfies_user_read_own" ON storage.objects;
CREATE POLICY "selfies_user_read_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'selfies' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "selfies_hr_admin_read_all" ON storage.objects;
CREATE POLICY "selfies_hr_admin_read_all" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'selfies' AND (
      public.is_admin(auth.uid())
      OR public.has_role(auth.uid(), 'hr'::public.app_role)
    )
  );