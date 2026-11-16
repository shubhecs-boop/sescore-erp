ALTER TABLE public.leave_requests
  ADD COLUMN start_half_period TEXT CHECK (start_half_period IN ('AM','PM')),
  ADD COLUMN end_half_period TEXT CHECK (end_half_period IN ('AM','PM'));