-- Rollback for 009_hole_map_locations.sql
-- Why: removes map coordinates and restores the vague addresses. The Map tab then
-- shows the hole list without a map.

alter table public.holes drop column if exists lat, drop column if exists lng;

update public.holes set address = 'The Grid, Greenville NC' where number in (2, 3);
update public.holes set address = 'Downtown Greenville NC' where number in (6, 8);
update public.holes set address = 'Greenville NC' where number = 9;
