ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.equipment_breakdowns ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}';