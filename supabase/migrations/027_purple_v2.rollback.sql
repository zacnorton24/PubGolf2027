-- Rollback for 027_purple_v2.sql
-- Why: removes Purple V2. Collins and Henry go back to Reserve; Clark and Spivey are
-- removed (with any scores they have). Purple V2's team strokes are deleted with the team.

update public.players set team_id = 5 where name in ('Collins', 'Henry');
delete from public.players where name in ('Clark', 'Spivey') and team_id = 6;
delete from public.teams where id = 6;
