-- Service tickets: site, quotation / sales-bill references, SLA and DLP tracking.
-- Run once in Supabase → SQL editor (or `supabase db push`).

alter table public.complaints
  add column if not exists site_name     text,
  add column if not exists quotation_id  uuid references public.quotations(id) on delete set null,
  add column if not exists invoice_id    uuid references public.gst_invoices(id) on delete set null,
  add column if not exists sla_hours     integer not null default 48,
  add column if not exists sla_due_at    timestamptz,
  add column if not exists dlp_end_date  date,
  add column if not exists assigned_to   uuid,
  add column if not exists resolution    text,
  add column if not exists ticket_no     text;

create index if not exists complaints_client_idx on public.complaints (client_id);
create index if not exists complaints_status_idx on public.complaints (status);
create index if not exists complaints_sla_due_idx on public.complaints (sla_due_at);

-- Default SLA clock: raised_at + sla_hours (kept in sync by trigger so reports can query it directly).
create or replace function public.complaints_set_sla_due()
returns trigger language plpgsql as $$
begin
  if new.raised_at is null then new.raised_at := now(); end if;
  if new.sla_due_at is null or (tg_op = 'UPDATE' and (new.sla_hours is distinct from old.sla_hours or new.raised_at is distinct from old.raised_at)) then
    new.sla_due_at := new.raised_at + make_interval(hours => coalesce(new.sla_hours, 48));
  end if;
  if new.ticket_no is null then
    new.ticket_no := 'TKT-' || to_char(coalesce(new.raised_at, now()), 'YYMM') || '-' || lpad((floor(random() * 9000) + 1000)::text, 4, '0');
  end if;
  return new;
end $$;

drop trigger if exists trg_complaints_sla on public.complaints;
create trigger trg_complaints_sla
  before insert or update on public.complaints
  for each row execute function public.complaints_set_sla_due();

comment on column public.complaints.sla_due_at is 'Resolution deadline = raised_at + sla_hours';
comment on column public.complaints.dlp_end_date is 'Defect Liability Period end for the referenced site / contract';
