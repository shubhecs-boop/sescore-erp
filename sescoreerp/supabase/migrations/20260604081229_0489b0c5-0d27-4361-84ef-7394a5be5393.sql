
-- Tenders
DROP POLICY IF EXISTS "tenders_read_all" ON public.tenders;
CREATE POLICY "tenders_read_priv" ON public.tenders FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role]));

DROP POLICY IF EXISTS "tdocs_read_all" ON public.tender_documents;
CREATE POLICY "tdocs_read_priv" ON public.tender_documents FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role]));

DROP POLICY IF EXISTS "tc_read_all" ON public.tender_competitors;
CREATE POLICY "tc_read_priv" ON public.tender_competitors FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role]));

DROP POLICY IF EXISTS "emd_read_all" ON public.tender_emd_bg;
CREATE POLICY "emd_read_priv" ON public.tender_emd_bg FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role,'accounts'::app_role]));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tender_eligibility_items','tender_milestones','tender_oem_compliance',
    'tender_pre_bid_meetings','tender_queries','tender_scrape_jobs',
    'tender_scrape_settings','tender_portals','tender_bid_workflow_steps','competitor_intel'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_read_all" ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "compi_read_all" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS r ON public.%I', t);
    EXECUTE format($f$
      CREATE POLICY "%s_read_priv" ON public.%I FOR SELECT TO authenticated
      USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role]))
    $f$, t, t);
  END LOOP;
END $$;

-- Finance
DROP POLICY IF EXISTS "invoices_read_all" ON public.invoices;
CREATE POLICY "invoices_read_priv" ON public.invoices FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role,'project_manager'::app_role,'tender_manager'::app_role]));

DROP POLICY IF EXISTS "gi_r" ON public.gst_invoices;
CREATE POLICY "gi_read_priv" ON public.gst_invoices FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "gil_r" ON public.gst_invoice_lines;
CREATE POLICY "gil_read_priv" ON public.gst_invoice_lines FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "cdn_read" ON public.credit_debit_notes;
CREATE POLICY "cdn_read_priv" ON public.credit_debit_notes FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "ba_r" ON public.bank_accounts;
CREATE POLICY "ba_read_priv" ON public.bank_accounts FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "view bsl" ON public.bank_statement_lines;
CREATE POLICY "bsl_read_priv" ON public.bank_statement_lines FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "view brm" ON public.bank_reconciliation_matches;
CREATE POLICY "brm_read_priv" ON public.bank_reconciliation_matches FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "bp_r" ON public.bill_payments;
CREATE POLICY "bp_read_priv" ON public.bill_payments FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "pa_r" ON public.party_advances;
CREATE POLICY "pa_read_priv" ON public.party_advances FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "ap_r" ON public.accounting_periods;
CREATE POLICY "ap_read_priv" ON public.accounting_periods FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "coa_read" ON public.chart_of_accounts;
CREATE POLICY "coa_read_priv" ON public.chart_of_accounts FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "cf_r" ON public.cashflow_entries;
CREATE POLICY "cf_read_priv" ON public.cashflow_entries FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DROP POLICY IF EXISTS "ir_r" ON public.invoice_receipts;
CREATE POLICY "ir_read_priv" ON public.invoice_receipts FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['journal_entries','journal_lines','tds_entries','fixed_assets','fixed_asset_depreciation','statutory_returns'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS r ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS read_all ON public.%I', t);
    BEGIN
      EXECUTE format($f$
        CREATE POLICY "%s_read_priv" ON public.%I FOR SELECT TO authenticated
        USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role]))
      $f$, t, t);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- Payroll
DROP POLICY IF EXISTS "pr_r" ON public.payroll_runs;
DROP POLICY IF EXISTS "payroll_runs read auth" ON public.payroll_runs;
CREATE POLICY "pr_read_priv" ON public.payroll_runs FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'accounts'::app_role,'hr'::app_role]));

DROP POLICY IF EXISTS "pc_read" ON public.payroll_components;
CREATE POLICY "pc_read_priv" ON public.payroll_components FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'accounts'::app_role,'hr'::app_role]));

-- HR sensitive
DROP POLICY IF EXISTS "employee_loans read auth" ON public.employee_loans;
CREATE POLICY "loans_read_priv" ON public.employee_loans FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM employees e WHERE e.id = employee_loans.employee_id AND e.user_id = auth.uid())
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role])
);

DROP POLICY IF EXISTS "fnf read auth" ON public.fnf_settlements;
CREATE POLICY "fnf_read_priv" ON public.fnf_settlements FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM employees e WHERE e.id = fnf_settlements.employee_id AND e.user_id = auth.uid())
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role])
);

DROP POLICY IF EXISTS "expense_claims read auth" ON public.expense_claims;
DROP POLICY IF EXISTS "expense_claims write auth" ON public.expense_claims;
CREATE POLICY "expense_claims_read_priv" ON public.expense_claims FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM employees e WHERE e.id = expense_claims.employee_id AND e.user_id = auth.uid())
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role,'project_manager'::app_role])
);
CREATE POLICY "expense_claims_write_self" ON public.expense_claims FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "expense_claims_update_priv" ON public.expense_claims FOR UPDATE TO authenticated
USING (
  EXISTS (SELECT 1 FROM employees e WHERE e.id = expense_claims.employee_id AND e.user_id = auth.uid())
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'accounts'::app_role,'project_manager'::app_role])
);

DROP POLICY IF EXISTS "hr_tickets read auth" ON public.hr_tickets;
CREATE POLICY "hr_tickets_read_priv" ON public.hr_tickets FOR SELECT TO authenticated
USING (
  raised_by = auth.uid()
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role])
);

DROP POLICY IF EXISTS "att_reg read auth" ON public.attendance_regularization;
CREATE POLICY "att_reg_read_priv" ON public.attendance_regularization FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM employees e WHERE e.id = attendance_regularization.employee_id AND e.user_id = auth.uid())
  OR has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'hr'::app_role,'project_manager'::app_role])
);

-- CRM
DROP POLICY IF EXISTS "lr_r" ON public.leads;
DROP POLICY IF EXISTS "cl_r" ON public.clients;
DROP POLICY IF EXISTS "qu_r" ON public.quotations;
DROP POLICY IF EXISTS "ql_r" ON public.quotation_lines;
DROP POLICY IF EXISTS "contracts_r" ON public.contracts;
DROP POLICY IF EXISTS "int_r" ON public.interactions;
DROP POLICY IF EXISTS "comp_r" ON public.complaints;
DROP POLICY IF EXISTS "co_r" ON public.consultants;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['leads','clients','quotations','quotation_lines','contracts','interactions','complaints','consultants'] LOOP
    BEGIN
      EXECUTE format($f$
        CREATE POLICY "%s_read_priv" ON public.%I FOR SELECT TO authenticated
        USING (has_any_role(auth.uid(), ARRAY['super_admin'::app_role,'admin'::app_role,'director'::app_role,'tender_manager'::app_role,'accounts'::app_role,'project_manager'::app_role]))
      $f$, t, t);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;
