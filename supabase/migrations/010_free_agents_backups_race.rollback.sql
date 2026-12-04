-- Rollback for 010_free_agents_backups_race.sql
-- Why: removes backup bars and free agents, and restores the old hole 4 rule.
-- Free agents (players with no team) are put on team 1, since every player must have a
-- team again. Undo the site to the commit before 010 as well, or it will look for the
-- backup columns.

update public.players set team_id = (select min(id) from public.teams) where team_id is null;
alter table public.players alter column team_id set not null;

alter table public.holes
  drop column if exists backup_name,
  drop column if exists backup_address,
  drop column if exists backup_lat,
  drop column if exists backup_lng,
  drop column if exists use_backup;

update public.holes set rule = 'Individual race: one person per team.' where number = 4;
