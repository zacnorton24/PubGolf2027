-- Rollback for 011_reserve_green_purple.sql
-- Why: removes the four new photos, puts Schwartz back on Black, removes the Reserve team, and restores the
-- Team 3 / Team 4 names and the Player 2/3/4 placeholders.
-- Anyone else on Reserve at rollback time becomes a free agent (no team).

update public.players set photo_url = null where name in ('Henry', 'Z.Willer', 'G.Sharer', 'N.Willer');
update public.players set team_id = 1 where name = 'Schwartz';
update public.players set team_id = null where team_id = 5;
delete from public.teams where id = 5;
alter table public.teams drop column if exists reserve;

update public.teams set name = 'Team 3', color = '#6a8a72' where id = 3;
update public.teams set name = 'Team 4', color = '#6a8a72' where id = 4;

update public.players set name = 'Player 2' where team_id = 4 and name = 'Henry';
update public.players set name = 'Player 3' where team_id = 4 and name = 'Clemmons';
update public.players set name = 'Player 4' where team_id = 4 and name = 'Pisarcik';
