-- Rollback for 001_pub_golf_schema.sql
-- Why: removes everything 001 created. WARNING: deletes all teams, players, and scores.
-- Dropping the tables also removes them from realtime.

drop table if exists public.scores;
drop table if exists public.players;
drop table if exists public.teams;
drop table if exists public.referees;
drop function if exists public.is_referee();
