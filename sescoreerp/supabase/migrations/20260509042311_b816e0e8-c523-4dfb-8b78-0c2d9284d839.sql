
-- Indent line items
CREATE TABLE IF NOT EXISTS public.purchase_indent_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  indent_id uuid NOT NULL REFERENCES public.purchase_indents(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.item_master(id),
  description text,
  qty numeric NOT NULL DEFAULT 0,
  uom text,
  target_rate numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pil_indent ON public.purchase_indent_lines(indent_id);

ALTER TABLE public.purchase_indent_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read indent lines" ON public.purchase_indent_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "Write indent lines" ON public.purchase_indent_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::public.app_role[]));

-- Link rfqs to indent
ALTER TABLE public.rfqs ADD COLUMN IF NOT EXISTS indent_id uuid REFERENCES public.purchase_indents(id);

-- PO lines
CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.item_master(id),
  description text,
  qty numeric NOT NULL DEFAULT 0,
  uom text,
  rate numeric NOT NULL DEFAULT 0,
  gst_rate numeric DEFAULT 18,
  amount numeric GENERATED ALWAYS AS (qty * rate) STORED,
  received_qty numeric NOT NULL DEFAULT 0,
  indent_line_id uuid REFERENCES public.purchase_indent_lines(id),
  rfq_response_id uuid REFERENCES public.rfq_responses(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pol_po ON public.purchase_order_lines(po_id);

ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read po lines" ON public.purchase_order_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "Write po lines" ON public.purchase_order_lines FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['super_admin','admin','purchase_manager']::public.app_role[]));

-- Link PO to RFQ
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS rfq_id uuid REFERENCES public.rfqs(id);
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS indent_id uuid REFERENCES public.purchase_indents(id);

-- Link GRN line to PO line for received_qty rollup
ALTER TABLE public.grn_lines ADD COLUMN IF NOT EXISTS po_line_id uuid REFERENCES public.purchase_order_lines(id);

-- Trigger to roll up received quantity onto PO lines
CREATE OR REPLACE FUNCTION public.rollup_po_received_qty()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.po_line_id IS NOT NULL THEN
      UPDATE public.purchase_order_lines
      SET received_qty = COALESCE((SELECT SUM(qty_accepted) FROM public.grn_lines WHERE po_line_id = OLD.po_line_id), 0)
      WHERE id = OLD.po_line_id;
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.po_line_id IS NOT NULL THEN
    UPDATE public.purchase_order_lines
    SET received_qty = COALESCE((SELECT SUM(qty_accepted) FROM public.grn_lines WHERE po_line_id = NEW.po_line_id), 0)
    WHERE id = NEW.po_line_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grn_lines_rollup ON public.grn_lines;
CREATE TRIGGER trg_grn_lines_rollup
AFTER INSERT OR UPDATE OR DELETE ON public.grn_lines
FOR EACH ROW EXECUTE FUNCTION public.rollup_po_received_qty();
