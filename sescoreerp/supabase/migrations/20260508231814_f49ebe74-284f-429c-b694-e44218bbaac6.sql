ALTER TABLE public.tenders
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS submission_ref_no text,
  ADD COLUMN IF NOT EXISTS submission_proof_url text,
  ADD COLUMN IF NOT EXISTS submission_proof_path text,
  ADD COLUMN IF NOT EXISTS submission_notes text,
  ADD COLUMN IF NOT EXISTS our_rank integer,
  ADD COLUMN IF NOT EXISTS l1_bidder text,
  ADD COLUMN IF NOT EXISTS l1_price numeric(16,2),
  ADD COLUMN IF NOT EXISTS awarded_value numeric(16,2),
  ADD COLUMN IF NOT EXISTS lost_reason text,
  ADD COLUMN IF NOT EXISTS outcome_notes text,
  ADD COLUMN IF NOT EXISTS outcome_recorded_at timestamptz,
  ADD COLUMN IF NOT EXISTS outcome_recorded_by uuid;

CREATE INDEX IF NOT EXISTS idx_tenders_submitted_at ON public.tenders(submitted_at);
CREATE INDEX IF NOT EXISTS idx_tenders_lost_reason ON public.tenders(lost_reason);