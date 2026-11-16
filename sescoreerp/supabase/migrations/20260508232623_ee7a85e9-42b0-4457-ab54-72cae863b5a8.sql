
ALTER TABLE public.tender_emd_bg
  ADD COLUMN IF NOT EXISTS expected_return_date date,
  ADD COLUMN IF NOT EXISTS refund_requested_on date,
  ADD COLUMN IF NOT EXISTS refund_received_on date,
  ADD COLUMN IF NOT EXISTS refund_amount numeric,
  ADD COLUMN IF NOT EXISTS refund_reference text,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS claim_against text;

CREATE INDEX IF NOT EXISTS idx_emd_status ON public.tender_emd_bg(status);
CREATE INDEX IF NOT EXISTS idx_emd_bank ON public.tender_emd_bg(bank_name);
