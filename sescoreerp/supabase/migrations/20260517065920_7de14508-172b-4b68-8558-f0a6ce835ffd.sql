
-- Seed demo accounts. Idempotent: safe to re-run.
DO $$
DECLARE
  demo RECORD;
  v_user_id uuid;
  v_vendor_id uuid;
BEGIN
  FOR demo IN
    SELECT * FROM (VALUES
      ('demo.admin@sesprojects.test',   'DemoAdmin@2026',   'Demo Admin',           'System Administrator', 'IT',                  'admin'::public.app_role),
      ('demo.hr@sesprojects.test',      'DemoHR@2026',      'Demo HR Manager',      'HR Manager',           'Human Resources',     'hr'::public.app_role),
      ('demo.finance@sesprojects.test', 'DemoFinance@2026', 'Demo Finance Lead',    'Finance Controller',   'Finance & Accounts',  'accounts'::public.app_role),
      ('demo.pm@sesprojects.test',      'DemoPM@2026',      'Demo Project Manager', 'Project Manager',      'Projects',            'project_manager'::public.app_role),
      ('demo.vendor@sesprojects.test',  'DemoVendor@2026',  'Demo Vendor',          'Authorized Signatory', 'External',            'vendor'::public.app_role)
    ) AS t(email, password, full_name, designation, department, role)
  LOOP
    SELECT id INTO v_user_id FROM auth.users WHERE email = demo.email;

    IF v_user_id IS NULL THEN
      v_user_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id, 'authenticated', 'authenticated', demo.email,
        crypt(demo.password, gen_salt('bf')),
        now(),
        jsonb_build_object('provider','email','providers', jsonb_build_array('email')),
        jsonb_build_object('full_name', demo.full_name),
        now(), now(), '', '', '', ''
      );

      INSERT INTO auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), v_user_id, v_user_id::text,
        jsonb_build_object('sub', v_user_id::text, 'email', demo.email, 'email_verified', true),
        'email', now(), now(), now()
      );
    ELSE
      -- Reset password and re-confirm email
      UPDATE auth.users
         SET encrypted_password = crypt(demo.password, gen_salt('bf')),
             email_confirmed_at = COALESCE(email_confirmed_at, now()),
             raw_user_meta_data = jsonb_build_object('full_name', demo.full_name),
             updated_at = now()
       WHERE id = v_user_id;
    END IF;

    -- Profile (handle_new_user trigger may have already inserted it; upsert to be sure)
    INSERT INTO public.profiles (id, email, full_name, designation, department)
    VALUES (v_user_id, demo.email, demo.full_name, demo.designation, demo.department)
    ON CONFLICT (id) DO UPDATE
      SET email = EXCLUDED.email,
          full_name = EXCLUDED.full_name,
          designation = EXCLUDED.designation,
          department = EXCLUDED.department;

    -- Roles: keep only the demo role
    DELETE FROM public.user_roles WHERE user_id = v_user_id;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_user_id, demo.role)
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Vendor portal link for the vendor demo account
    IF demo.role = 'vendor'::public.app_role THEN
      SELECT id INTO v_vendor_id FROM public.vendors ORDER BY created_at LIMIT 1;
      IF v_vendor_id IS NULL THEN
        INSERT INTO public.vendors (name, category, approved)
        VALUES ('Demo Vendor Co.', 'General', true)
        RETURNING id INTO v_vendor_id;
      END IF;
      INSERT INTO public.vendor_users (user_id, vendor_id, role, is_active)
      VALUES (v_user_id, v_vendor_id, 'owner', true)
      ON CONFLICT (user_id) DO UPDATE
        SET vendor_id = EXCLUDED.vendor_id,
            role = 'owner',
            is_active = true;
    END IF;
  END LOOP;
END $$;
