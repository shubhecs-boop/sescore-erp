-- Client portal role. Must run in its own transaction before 20261025120100 (Postgres
-- cannot use a new enum value in the same transaction that adds it).
alter type public.app_role add value if not exists 'client';
