-- Rollback for 013_roster_reserve_lee.sql
-- Why: Collins and Henry go back to Purple and Lee is removed (Lee's scores too).

update public.players set team_id = 4 where name in ('Collins', 'Henry');
delete from public.players where name = 'Lee' and team_id = 1;
