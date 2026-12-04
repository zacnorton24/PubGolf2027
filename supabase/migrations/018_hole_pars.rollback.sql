-- Rollback for 018_hole_pars.sql
-- Why: removes par from the holes. The app then hides par everywhere.

alter table public.holes drop column if exists par;
