
ALTER TABLE public.equipment
  ADD COLUMN IF NOT EXISTS documents text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS useful_life_years integer,
  ADD COLUMN IF NOT EXISTS salvage_value numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS depreciation_method text NOT NULL DEFAULT 'straight_line',
  ADD COLUMN IF NOT EXISTS depreciation_start_date date;

ALTER TABLE public.equipment
  ADD CONSTRAINT eq_dep_method_chk CHECK (depreciation_method IN ('straight_line','wdv','none'));
