-- Rollback for 004_new_lineup_and_editable_course.sql
-- Why: returns the database to the 5-team lineup with no editable course.
-- WARNING: deletes the current players, all scores, team scores, and any hole edits.
-- The website from the same commit as 004 needs these tables, so also revert the site
-- to the commit before 004 (git revert) or it will show a connection error.

drop table if exists public.hole_notes;
drop table if exists public.holes;
drop table if exists public.team_scores;

drop policy if exists "Referees add players" on public.players;
drop policy if exists "Referees remove players" on public.players;

delete from public.players;
alter table public.teams drop column name, drop column color;
update public.teams set lifeline_used = false, disqualified = false;
insert into public.teams (id) values (5) on conflict do nothing;

insert into public.players (team_id, name, sort) values
  (1, 'Nick', 0), (1, 'Zac', 1),
  (2, 'Zach', 0), (2, 'Kyle', 1),
  (3, 'Austin', 0), (3, 'Wade', 1),
  (4, 'Garrett', 0), (4, 'TBD', 1),
  (5, 'Spencer', 0), (5, 'Winston', 1);
