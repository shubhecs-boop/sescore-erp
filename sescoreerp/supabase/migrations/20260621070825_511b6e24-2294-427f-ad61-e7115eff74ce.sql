
-- ============ 1. search_path on compliance_events_touch ============
CREATE OR REPLACE FUNCTION public.compliance_events_touch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

-- ============ 2. Revoke anon EXECUTE on internal SECURITY DEFINER trigger helpers ============
REVOKE EXECUTE ON FUNCTION public.documents_set_company_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.prevent_profile_tenant_change() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.compliance_events_touch() FROM PUBLIC, anon;

-- ============ 3. Tenant-scoped SELECT policies (replace USING (true)) ============

-- Helper predicate macro reused below:
--   public.is_global_viewer() OR EXISTS (SELECT 1 FROM <parent> p WHERE p.id = t.<fk> AND p.company_id = public.current_company_id())

-- ---- inventory_items (master with company_id? no — use item_master parent) ----
-- inventory_items has no company link; treat as system-wide read for roles
DROP POLICY IF EXISTS inventory_items_read_all ON public.inventory_items;
CREATE POLICY inventory_items_read ON public.inventory_items FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR public.has_any_role(auth.uid(), ARRAY['admin','super_admin','purchase_manager','store_keeper','project_manager','site_engineer','accounts']::public.app_role[])
);

-- ---- inventory_stock / inventory_batches / stock_movements / item_serials: scope via warehouse->company ----
DROP POLICY IF EXISTS is_r ON public.inventory_stock;
CREATE POLICY is_r ON public.inventory_stock FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.warehouses w WHERE w.id = inventory_stock.warehouse_id AND w.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS "ib read" ON public.inventory_batches;
CREATE POLICY ib_read ON public.inventory_batches FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.warehouses w WHERE w.id = inventory_batches.warehouse_id AND w.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS sm_r ON public.stock_movements;
CREATE POLICY sm_r ON public.stock_movements FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.item_master i WHERE i.id = stock_movements.item_id AND i.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS iser_r ON public.item_serials;
CREATE POLICY iser_r ON public.item_serials FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.item_master i WHERE i.id = item_serials.item_id AND i.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS irh_r ON public.item_rate_history;
CREATE POLICY irh_r ON public.item_rate_history FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.item_master i WHERE i.id = item_rate_history.item_id AND i.company_id = public.current_company_id())
);

-- ---- stock_counts/stock_count_lines via warehouse ----
DROP POLICY IF EXISTS "sc read" ON public.stock_counts;
CREATE POLICY sc_read ON public.stock_counts FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.warehouses w WHERE w.id = stock_counts.warehouse_id AND w.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS "scl read" ON public.stock_count_lines;
CREATE POLICY scl_read ON public.stock_count_lines FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (
    SELECT 1 FROM public.stock_counts sc
    JOIN public.warehouses w ON w.id = sc.warehouse_id
    WHERE sc.id = stock_count_lines.count_id AND w.company_id = public.current_company_id()
  )
);

-- ---- grns/grn_lines via purchase_orders ----
DROP POLICY IF EXISTS grn_r ON public.grns;
CREATE POLICY grn_r ON public.grns FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = grns.po_id AND po.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS grnl_r ON public.grn_lines;
CREATE POLICY grnl_r ON public.grn_lines FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (
    SELECT 1 FROM public.grns g
    JOIN public.purchase_orders po ON po.id = g.po_id
    WHERE g.id = grn_lines.grn_id AND po.company_id = public.current_company_id()
  )
);

-- ---- rfq_lines via rfqs ----
DROP POLICY IF EXISTS rfql_r ON public.rfq_lines;
CREATE POLICY rfql_r ON public.rfq_lines FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.rfqs r WHERE r.id = rfq_lines.rfq_id AND r.company_id = public.current_company_id())
);

-- ---- work_order_lines via work_orders ----
DROP POLICY IF EXISTS wo_lines_r ON public.work_order_lines;
CREATE POLICY wo_lines_r ON public.work_order_lines FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.work_orders wo WHERE wo.id = work_order_lines.wo_id AND wo.company_id = public.current_company_id())
);

-- ---- rate_contract_items via rate_contracts ----
DROP POLICY IF EXISTS "rci read" ON public.rate_contract_items;
CREATE POLICY rci_read ON public.rate_contract_items FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.rate_contracts rc WHERE rc.id = rate_contract_items.contract_id AND rc.company_id = public.current_company_id())
);

-- ---- equipment_* via equipment ----
DROP POLICY IF EXISTS ea_read ON public.equipment_assignments;
CREATE POLICY ea_read ON public.equipment_assignments FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_assignments.equipment_id AND e.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS eqt_read ON public.equipment_transfers;
CREATE POLICY eqt_read ON public.equipment_transfers FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_transfers.equipment_id AND e.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS eqta_read ON public.equipment_transfer_audit;
CREATE POLICY eqta_read ON public.equipment_transfer_audit FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (
    SELECT 1 FROM public.equipment_transfers et
    JOIN public.equipment e ON e.id = et.equipment_id
    WHERE et.id = equipment_transfer_audit.transfer_id AND e.company_id = public.current_company_id()
  )
);

DROP POLICY IF EXISTS eb_read ON public.equipment_breakdowns;
CREATE POLICY eb_read ON public.equipment_breakdowns FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_breakdowns.equipment_id AND e.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS "esl read" ON public.equipment_shift_logs;
CREATE POLICY esl_read ON public.equipment_shift_logs FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_shift_logs.equipment_id AND e.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS fl_read ON public.equipment_fuel_logs;
CREATE POLICY fl_read ON public.equipment_fuel_logs FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_fuel_logs.equipment_id AND e.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS "er read" ON public.equipment_rentals;
CREATE POLICY er_read ON public.equipment_rentals FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = equipment_rentals.project_id AND p.company_id = public.current_company_id())
  OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = equipment_rentals.vendor_id AND v.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS em_read ON public.equipment_maintenance;
CREATE POLICY em_read ON public.equipment_maintenance FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.equipment e WHERE e.id = equipment_maintenance.equipment_id AND e.company_id = public.current_company_id())
);

-- ---- project-scoped tables ----
DROP POLICY IF EXISTS dpr_r ON public.dpr_entries;
CREATE POLICY dpr_r ON public.dpr_entries FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = dpr_entries.project_id AND p.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS pb_r ON public.project_budgets;
CREATE POLICY pb_r ON public.project_budgets FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_budgets.project_id AND p.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS r ON public.project_handover;
CREATE POLICY ph_read ON public.project_handover FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_handover.project_id AND p.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS r ON public.snag_items;
CREATE POLICY snag_items_read ON public.snag_items FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = snag_items.project_id AND p.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS mc_r ON public.material_consumption;
CREATE POLICY mc_r ON public.material_consumption FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = material_consumption.project_id AND p.company_id = public.current_company_id())
);

DROP POLICY IF EXISTS r ON public.material_reconciliation;
CREATE POLICY mr_read ON public.material_reconciliation FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = material_reconciliation.project_id AND p.company_id = public.current_company_id())
);

-- ---- ppe_issuance via employee ----
DROP POLICY IF EXISTS "ppe read auth" ON public.ppe_issuance;
CREATE POLICY ppe_read ON public.ppe_issuance FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.employees e WHERE e.id = ppe_issuance.employee_id AND e.company_id = public.current_company_id())
);

-- ---- drawing_revisions via drawing_register ----
DROP POLICY IF EXISTS r ON public.drawing_revisions;
CREATE POLICY drev_read ON public.drawing_revisions FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.drawing_register d WHERE d.id = drawing_revisions.drawing_id AND d.company_id = public.current_company_id())
);

-- ---- doc_versions via documents ----
DROP POLICY IF EXISTS dv_r ON public.doc_versions;
CREATE POLICY dv_r ON public.doc_versions FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.documents d WHERE d.id = doc_versions.document_id AND d.company_id = public.current_company_id())
);

-- ---- qa_ncr_audit via qa_ncrs ----
DROP POLICY IF EXISTS "view qa_ncr_audit" ON public.qa_ncr_audit;
CREATE POLICY qa_ncr_audit_read ON public.qa_ncr_audit FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.qa_ncrs n WHERE n.id = qa_ncr_audit.ncr_id AND n.company_id = public.current_company_id())
);

-- ---- hse_incident_actions via hse_incidents ----
DROP POLICY IF EXISTS "view hse_incident_actions" ON public.hse_incident_actions;
CREATE POLICY hse_actions_read ON public.hse_incident_actions FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.hse_incidents h WHERE h.id = hse_incident_actions.incident_id AND h.company_id = public.current_company_id())
);

-- ---- stores_indent_items via stores_indents ----
DROP POLICY IF EXISTS "sii read" ON public.stores_indent_items;
CREATE POLICY sii_read ON public.stores_indent_items FOR SELECT TO authenticated
USING (
  public.is_global_viewer()
  OR EXISTS (SELECT 1 FROM public.stores_indents s WHERE s.id = stores_indent_items.indent_id AND s.company_id = public.current_company_id())
);

-- ---- branches already has company_id; scope it ----
DROP POLICY IF EXISTS branches_read_auth ON public.branches;
CREATE POLICY branches_read ON public.branches FOR SELECT TO authenticated
USING (public.is_global_viewer() OR company_id = public.current_company_id());

-- ============ 4. Config/master tables — restrict to privileged roles ============
DROP POLICY IF EXISTS ns_read_auth ON public.number_series;
CREATE POLICY ns_read ON public.number_series FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','purchase_manager','store_keeper','hr','project_manager','tender_manager']::public.app_role[]));

DROP POLICY IF EXISTS skills_read_all ON public.skills;
CREATE POLICY skills_read ON public.skills FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]));

DROP POLICY IF EXISTS shifts_read_all ON public.shifts;
CREATE POLICY shifts_read ON public.shifts FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr','project_manager','site_engineer']::public.app_role[]));

DROP POLICY IF EXISTS emp_shifts_read_all ON public.employee_shifts;
CREATE POLICY emp_shifts_read ON public.employee_shifts FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr','project_manager']::public.app_role[]));

DROP POLICY IF EXISTS esc_rules_read ON public.escalation_rules;
CREATE POLICY esc_rules_read ON public.escalation_rules FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[]));

DROP POLICY IF EXISTS sla_read_all ON public.payroll_sla_settings;
CREATE POLICY sla_read ON public.payroll_sla_settings FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','hr','accounts']::public.app_role[]));

DROP POLICY IF EXISTS wf_def_read ON public.workflow_definitions;
CREATE POLICY wf_def_read ON public.workflow_definitions FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','project_manager','purchase_manager']::public.app_role[]));

DROP POLICY IF EXISTS itt_r ON public.invoice_terms_templates;
CREATE POLICY itt_r ON public.invoice_terms_templates FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','tender_manager']::public.app_role[]));

DROP POLICY IF EXISTS lr_r ON public.labour_rates;
CREATE POLICY lr_r ON public.labour_rates FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','accounts','hr','project_manager']::public.app_role[]));

DROP POLICY IF EXISTS aw_r ON public.approval_workflows;
CREATE POLICY aw_r ON public.approval_workflows FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[]));

DROP POLICY IF EXISTS as_r ON public.approval_steps;
CREATE POLICY as_r ON public.approval_steps FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin']::public.app_role[]));
