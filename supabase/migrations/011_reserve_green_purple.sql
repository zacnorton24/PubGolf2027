-- 011: Reserve team, Green and Purple teams, new players
-- Why:
--   * A Reserve team (no colour) holds players who aren't playing for a team right now.
--     It is not scored: no leaderboard row, no scorecard, no chart line.
--     Schwartz moves there from Black.
--   * Team 3 (the Sharers) becomes Green. Team 4 becomes Purple.
--   * Henry, Clemmons and Pisarcik join Purple, taking the Player 2/3/4 placeholder spots
--     (renaming keeps the rows, so nothing else changes).
--   * Profile photos for Henry, Z.Willer, G.Sharer and N.Willer (files in assets/players/).

alter table public.teams add column reserve boolean not null default false;

insert into public.teams (id, name, color, reserve) values (5, 'Reserve', '', true);

update public.teams set name = 'Green', color = '#2e7d32' where id = 3;
update public.teams set name = 'Purple', color = '#5b2a86' where id = 4;

update public.players set team_id = 5, sort = 0 where name = 'Schwartz';

update public.players set name = 'Henry' where team_id = 4 and name = 'Player 2';
update public.players set name = 'Clemmons' where team_id = 4 and name = 'Player 3';
update public.players set name = 'Pisarcik' where team_id = 4 and name = 'Player 4';

update public.players set photo_url = 'assets/players/henry.jpg' where name = 'Henry';
update public.players set photo_url = 'assets/players/zwiller.jpg' where name = 'Z.Willer';
update public.players set photo_url = 'assets/players/gsharer.jpg' where name = 'G.Sharer';
update public.players set photo_url = 'assets/players/nwiller.jpg' where name = 'N.Willer';
