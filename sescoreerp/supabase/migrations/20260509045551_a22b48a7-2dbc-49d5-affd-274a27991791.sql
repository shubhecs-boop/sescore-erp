-- 1. Add warehouse_id to GRNs
ALTER TABLE public.grns ADD COLUMN IF NOT EXISTS warehouse_id uuid REFERENCES public.warehouses(id);
ALTER TABLE public.grns ADD COLUMN IF NOT EXISTS posted_to_stock boolean NOT NULL DEFAULT false;

-- 2. Function to apply a stock movement to inventory_stock
CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  src_qty numeric;
BEGIN
  -- For movements that reduce source stock, validate availability
  IF NEW.from_warehouse IS NOT NULL AND NEW.movement_type IN ('transfer','issue','return') THEN
    SELECT qty INTO src_qty FROM public.inventory_stock
      WHERE warehouse_id = NEW.from_warehouse AND item_id = NEW.item_id;
    IF COALESCE(src_qty,0) < NEW.qty THEN
      RAISE EXCEPTION 'Insufficient stock at source warehouse: have %, need %', COALESCE(src_qty,0), NEW.qty;
    END IF;
  END IF;

  -- Debit source
  IF NEW.from_warehouse IS NOT NULL THEN
    INSERT INTO public.inventory_stock (warehouse_id, item_id, qty)
      VALUES (NEW.from_warehouse, NEW.item_id, -NEW.qty)
    ON CONFLICT (warehouse_id, item_id) DO UPDATE
      SET qty = public.inventory_stock.qty - NEW.qty, updated_at = now();
  END IF;

  -- Credit destination
  IF NEW.to_warehouse IS NOT NULL THEN
    INSERT INTO public.inventory_stock (warehouse_id, item_id, qty)
      VALUES (NEW.to_warehouse, NEW.item_id, NEW.qty)
    ON CONFLICT (warehouse_id, item_id) DO UPDATE
      SET qty = public.inventory_stock.qty + NEW.qty, updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_stock_movement ON public.stock_movements;
CREATE TRIGGER trg_apply_stock_movement
AFTER INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- 3. When a grn_line is added, auto-create a receipt stock_movement (only if grn has a warehouse)
CREATE OR REPLACE FUNCTION public.auto_post_grn_line_to_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wh uuid;
  posted boolean;
BEGIN
  SELECT warehouse_id, posted_to_stock INTO wh, posted FROM public.grns WHERE id = NEW.grn_id;
  IF wh IS NULL OR posted IS TRUE THEN
    RETURN NEW;
  END IF;
  IF NEW.item_id IS NULL OR COALESCE(NEW.qty_accepted, NEW.qty_received) <= 0 THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.stock_movements (item_id, to_warehouse, qty, movement_type, reference)
    VALUES (NEW.item_id, wh, COALESCE(NEW.qty_accepted, NEW.qty_received), 'receipt',
            (SELECT 'GRN ' || grn_no FROM public.grns WHERE id = NEW.grn_id));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grn_line_post_stock ON public.grn_lines;
CREATE TRIGGER trg_grn_line_post_stock
AFTER INSERT ON public.grn_lines
FOR EACH ROW EXECUTE FUNCTION public.auto_post_grn_line_to_stock();