-- Lead categories replace the separate Consultants page.
-- Run this once in Supabase → SQL editor (or via `supabase db push`).

alter table public.leads
  add column if not exists lead_type text not null default 'client';

alter table public.leads
  drop constraint if exists leads_lead_type_check;

alter table public.leads
  add constraint leads_lead_type_check
  check (lead_type in ('client','architect','mep','security_elv','pmc','contractor','govt','oem','other'));

create index if not exists leads_lead_type_idx on public.leads (lead_type);

comment on column public.leads.lead_type is
  'Category of lead: client | architect | mep | security_elv | pmc | contractor | govt | oem | other';

-- Optional: carry over any existing consultants as leads so nothing is lost.
insert into public.leads (company, contact_name, phone, email, notes, stage, lead_type, company_id, source)
select coalesce(c.firm, c.name), c.name, c.phone, c.email, c.notes, 'new',
       case
         when c.specialty ilike '%arch%' then 'architect'
         when c.specialty ilike '%mep%' or c.specialty ilike '%electr%' or c.specialty ilike '%hvac%' then 'mep'
         when c.specialty ilike '%secur%' or c.specialty ilike '%elv%' or c.specialty ilike '%cctv%' then 'security_elv'
         when c.specialty ilike '%pmc%' or c.specialty ilike '%project%' then 'pmc'
         else 'other'
       end,
       c.company_id, 'Consultant register'
from public.consultants c
where not exists (
  select 1 from public.leads l where l.company = coalesce(c.firm, c.name) and l.contact_name = c.name
);
