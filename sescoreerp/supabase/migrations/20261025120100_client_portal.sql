-- Client portal: client logins, client-raised service tickets with attachments, lead source types.
-- Run AFTER 20261025120000_client_role_enum.sql.

-- ---------- client_users: which login belongs to which client ----------
create table if not exists public.client_users (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique,
  client_id   uuid not null references public.clients(id) on delete cascade,
  is_active   boolean not null default true,
  invited_by  uuid,
  created_at  timestamptz not null default now()
);
alter table public.client_users enable row level security;

create or replace function public.client_id_for(_uid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select client_id from public.client_users where user_id = _uid and is_active limit 1;
$$;

drop policy if exists client_users_self_read on public.client_users;
create policy client_users_self_read on public.client_users for select to authenticated
  using (user_id = auth.uid() or public.is_admin(auth.uid())
         or public.has_any_role(auth.uid(), array['project_manager','tender_manager','accounts']::app_role[]));
drop policy if exists client_users_admin_write on public.client_users;
create policy client_users_admin_write on public.client_users for all to authenticated
  using (public.is_admin(auth.uid()) or public.has_any_role(auth.uid(), array['project_manager','tender_manager']::app_role[]))
  with check (public.is_admin(auth.uid()) or public.has_any_role(auth.uid(), array['project_manager','tender_manager']::app_role[]));

-- ---------- complaints: portal fields ----------
alter table public.complaints
  add column if not exists attachments jsonb not null default '[]'::jsonb,
  add column if not exists raised_by   uuid,
  add column if not exists channel     text not null default 'internal';

-- Internal users see all tickets; client users see only their client's.
drop policy if exists comp_r on public.complaints;
create policy comp_r on public.complaints for select to authenticated
  using (public.client_id_for(auth.uid()) is null or client_id = public.client_id_for(auth.uid()));
-- Client users may raise tickets for their own client only.
drop policy if exists comp_client_insert on public.complaints;
create policy comp_client_insert on public.complaints for insert to authenticated
  with check (client_id = public.client_id_for(auth.uid()) and channel = 'client_portal');

-- ---------- storage bucket for client uploads (invoice / SO-PO copies) ----------
insert into storage.buckets (id, name, public) values ('client-tickets', 'client-tickets', false)
  on conflict (id) do nothing;
drop policy if exists client_tickets_client_rw on storage.objects;
create policy client_tickets_client_rw on storage.objects for all to authenticated
  using (bucket_id = 'client-tickets' and (storage.foldername(name))[1] = public.client_id_for(auth.uid())::text)
  with check (bucket_id = 'client-tickets' and (storage.foldername(name))[1] = public.client_id_for(auth.uid())::text);
drop policy if exists client_tickets_internal_read on storage.objects;
create policy client_tickets_internal_read on storage.objects for select to authenticated
  using (bucket_id = 'client-tickets' and (public.is_admin(auth.uid())
         or public.has_any_role(auth.uid(), array['project_manager','accounts','tender_manager','site_engineer']::app_role[])));
-- Internal users may also attach files to tickets.
drop policy if exists client_tickets_internal_write on storage.objects;
create policy client_tickets_internal_write on storage.objects for insert to authenticated
  with check (bucket_id = 'client-tickets' and (public.is_admin(auth.uid())
         or public.has_any_role(auth.uid(), array['project_manager','accounts','tender_manager']::app_role[])));

-- ---------- leads: where did the lead come from ----------
alter table public.leads add column if not exists source_type text;
alter table public.leads drop constraint if exists leads_source_type_check;
alter table public.leads add constraint leads_source_type_check
  check (source_type is null or source_type in ('field_employee','social_media','contract_employee','third_party_agent','director','referral','website','tender_portal','walk_in','other'));
comment on column public.leads.source_type is 'Category of the lead source; leads.source holds the person/channel name';
