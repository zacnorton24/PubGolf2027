-- Rollback for 026_team_penalties.sql
-- Why: removes team penalties. Any team penalty strokes already given are lost.
-- Revert the site to the commit before 026 too, or saving team strokes will fail.

alter table public.team_scores drop column if exists penalties;
