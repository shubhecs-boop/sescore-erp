CREATE INDEX IF NOT EXISTS idx_eq_assign_project_dates
  ON public.equipment_assignments (project_id, assigned_from, assigned_to);

CREATE INDEX IF NOT EXISTS idx_eq_assign_eq_dates
  ON public.equipment_assignments (equipment_id, assigned_from, assigned_to);

-- Speeds up fuel variance windowed queries
CREATE INDEX IF NOT EXISTS idx_fuel_logs_date
  ON public.equipment_fuel_logs (log_date);
