-- Phase 3: Reporting Engine

create table if not exists public.report_definitions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  description text,
  source text not null,                          -- view or table name in public schema
  columns jsonb not null default '[]'::jsonb,    -- [{key,label,format?}]
  default_filters jsonb not null default '{}'::jsonb,
  allowed_roles app_role[] not null default array['super_admin','admin']::app_role[],
  default_format text not null default 'pdf',    -- pdf|xlsx|csv
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.report_schedules (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.report_definitions(id) on delete cascade,
  name text not null,
  cron text not null,                            -- e.g. '0 6 * * 1'
  filters jsonb not null default '{}'::jsonb,
  format text not null default 'pdf',
  recipients uuid[] not null default '{}',       -- user ids
  recipient_emails text[] not null default '{}', -- raw emails
  active boolean not null default true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.report_runs (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.report_definitions(id) on delete cascade,
  schedule_id uuid references public.report_schedules(id) on delete set null,
  status text not null default 'queued',         -- queued|running|success|failed
  format text not null,
  filters jsonb not null default '{}'::jsonb,
  row_count integer,
  artifact_url text,
  artifact_bucket text,
  artifact_path text,
  error text,
  generated_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ix_report_schedules_next on public.report_schedules(next_run_at) where active;
create index if not exists ix_report_runs_def on public.report_runs(definition_id, created_at desc);

-- Touch updated_at
create trigger trg_repdef_updated before update on public.report_definitions
  for each row execute function public.set_updated_at();
create trigger trg_repsched_updated before update on public.report_schedules
  for each row execute function public.set_updated_at();

-- RLS
alter table public.report_definitions enable row level security;
alter table public.report_schedules enable row level security;
alter table public.report_runs enable row level security;

create policy "repdef admin all" on public.report_definitions
  for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "repdef view by role" on public.report_definitions
  for select to authenticated using (
    public.is_admin(auth.uid())
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role = any(allowed_roles)
    )
  );

create policy "repsched admin all" on public.report_schedules
  for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "repsched own select" on public.report_schedules
  for select to authenticated using (created_by = auth.uid());
create policy "repsched own insert" on public.report_schedules
  for insert to authenticated with check (created_by = auth.uid());
create policy "repsched own update" on public.report_schedules
  for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());

create policy "reprun admin all" on public.report_runs
  for all to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
create policy "reprun own select" on public.report_runs
  for select to authenticated using (generated_by = auth.uid());
create policy "reprun own insert" on public.report_runs
  for insert to authenticated with check (generated_by = auth.uid());

-- Cron claim helper
create or replace function public.claim_due_report_schedules(_limit int default 10)
returns setof public.report_schedules
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with cte as (
    select id from public.report_schedules
    where active and (next_run_at is null or next_run_at <= now())
    order by next_run_at nulls first
    limit _limit
    for update skip locked
  )
  update public.report_schedules s
     set last_run_at = now()
    from cte where s.id = cte.id
  returning s.*;
end $$;
revoke execute on function public.claim_due_report_schedules(int) from public, anon;

-- Seed starter definitions
insert into public.report_definitions (code, name, description, source, columns, allowed_roles, default_format)
values
  ('ar_aging','AR Aging','Outstanding customer invoices by age bucket','gst_invoices',
    '[{"key":"invoice_no","label":"Invoice"},{"key":"invoice_date","label":"Date"},{"key":"due_date","label":"Due"},{"key":"total","label":"Total","format":"money"},{"key":"paid_amount","label":"Paid","format":"money"},{"key":"status","label":"Status"}]'::jsonb,
    array['super_admin','admin','accounts']::app_role[],'xlsx'),
  ('ap_aging','AP Aging','Vendor invoices outstanding by age bucket','vendor_invoices',
    '[{"key":"invoice_no","label":"Invoice"},{"key":"invoice_date","label":"Date"},{"key":"due_date","label":"Due"},{"key":"total_amount","label":"Total","format":"money"},{"key":"status","label":"Status"}]'::jsonb,
    array['super_admin','admin','accounts']::app_role[],'xlsx'),
  ('po_register','Purchase Order Register','All purchase orders with vendor and totals','purchase_orders',
    '[{"key":"po_no","label":"PO No"},{"key":"po_date","label":"Date"},{"key":"vendor_id","label":"Vendor"},{"key":"total_amount","label":"Total","format":"money"},{"key":"status","label":"Status"}]'::jsonb,
    array['super_admin','admin','purchase_manager','accounts']::app_role[],'xlsx'),
  ('payroll_register','Payroll Register','Monthly payroll lines by employee','payroll_lines',
    '[{"key":"employee_id","label":"Employee"},{"key":"gross","label":"Gross","format":"money"},{"key":"deductions","label":"Deductions","format":"money"},{"key":"net_pay","label":"Net","format":"money"}]'::jsonb,
    array['super_admin','admin','hr','accounts']::app_role[],'xlsx')
on conflict (code) do nothing;
