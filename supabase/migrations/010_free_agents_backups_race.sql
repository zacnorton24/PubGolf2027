-- 010: players without a team, backup bars, new hole 4 race rules
-- Run after 009 (it uses the map columns 009 adds).
-- Why:
--   * Every player is their own person: the referee can put anyone on any team, or on no
--     team at all (a free agent), so players.team_id can now be empty.
--   * Backup bars: if we can't get into Angus Grill, holes 3 AND 4 are both played at
--     300 S Summit. If we can't get into 5th Street, hole 9 goes back to Hardware.
--     The referee flips use_backup in the app; the course, map and directions follow it.
--   * Hole 4 is now an order race: each team picks a running order and runners race the
--     same number from the other teams. Strokes depend on order and finish (the app shows
--     the table: #1 runner 1/2/3/4, #2 runner 3/4/5/6, #3 runner 5/6/7/8, #4 runner 7/8/9/10).

alter table public.players alter column team_id drop not null;

alter table public.holes
  add column backup_name text,
  add column backup_address text,
  add column backup_lat double precision,
  add column backup_lng double precision,
  add column use_backup boolean not null default false;

update public.holes set
  backup_name = '300 S Summit',
  backup_address = '300 S Summit St, Greenville NC 27858',
  backup_lat = 35.6118850, backup_lng = -77.3671030
where number = 3;

update public.holes set
  backup_name = 'Hardware Bar',
  backup_address = '120 W 5th St, Downtown Greenville NC 27858',
  backup_lat = 35.6115491, backup_lng = -77.3738027
where number = 9;

update public.holes set
  rule = 'Order race: each team picks a running order. Runner #1 races the other teams'' #1s, then the #2s race, and so on. Strokes depend on your spot in the order and where you finish (see the table).'
where number = 4;
