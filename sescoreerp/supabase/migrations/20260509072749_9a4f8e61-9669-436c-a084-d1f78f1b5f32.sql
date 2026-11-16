
ALTER TABLE public.gst_invoices
  ADD COLUMN IF NOT EXISTS irn_ack_no TEXT,
  ADD COLUMN IF NOT EXISTS irn_ack_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS irn_signed_qr TEXT;

CREATE TABLE public.bank_statement_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_account_id UUID NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  txn_date DATE NOT NULL,
  narration TEXT,
  reference TEXT,
  debit NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit NUMERIC(14,2) NOT NULL DEFAULT 0,
  balance NUMERIC(14,2),
  status TEXT NOT NULL DEFAULT 'unmatched' CHECK (status IN ('unmatched','matched','ignored')),
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.bank_statement_lines(bank_account_id, txn_date DESC);
CREATE INDEX ON public.bank_statement_lines(status);
CREATE UNIQUE INDEX bsl_dedup ON public.bank_statement_lines
  (bank_account_id, txn_date, debit, credit, COALESCE(reference,''));

CREATE TABLE public.bank_reconciliation_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_line_id UUID NOT NULL REFERENCES public.bank_statement_lines(id) ON DELETE CASCADE,
  match_type TEXT NOT NULL CHECK (match_type IN ('invoice_receipt','bill_payment','manual')),
  invoice_receipt_id UUID REFERENCES public.invoice_receipts(id) ON DELETE SET NULL,
  bill_payment_id UUID REFERENCES public.bill_payments(id) ON DELETE SET NULL,
  matched_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  matched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  UNIQUE(statement_line_id)
);
CREATE INDEX ON public.bank_reconciliation_matches(invoice_receipt_id);
CREATE INDEX ON public.bank_reconciliation_matches(bill_payment_id);

ALTER TABLE public.bank_statement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_reconciliation_matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "view bsl" ON public.bank_statement_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "write bsl" ON public.bank_statement_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));

CREATE POLICY "view brm" ON public.bank_reconciliation_matches FOR SELECT TO authenticated USING (true);
CREATE POLICY "write brm" ON public.bank_reconciliation_matches FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts']::app_role[]));
