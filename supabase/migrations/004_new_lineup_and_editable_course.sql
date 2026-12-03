-- 004: new lineup (4 teams of 4), editable course, team-level strokes
-- Why:
--   * Teams are now Black, White, Team 3, Team 4 with four players each, and the referee
--     needs to rename/recolor teams and add, remove, or move players.
--   * Holes moved from the website code into the database so the referee can change any
--     location, drink, or rule by typing (e.g. Dan's has a cover → pick a new bar).
--   * hole_notes holds referee-only info (the hole 4 betting rule). Only referees can read it.
--   * team_scores holds strokes that belong to a whole team on a hole (relay placement, bets).
-- WARNING: replaces the old 5-team lineup, which also deletes any scores already entered.

-- Teams: name + colour
alter table public.teams
  add column name text not null default '',
  add column color text not null default '#6a8a72';

delete from public.players;
delete from public.teams where id = 5;
update public.teams set
  name = case id when 1 then 'Black' when 2 then 'White' when 3 then 'Team 3' else 'Team 4' end,
  color = case id when 1 then '#1a1a1a' when 2 then '#ffffff' else '#6a8a72' end,
  lifeline_used = false,
  disqualified = false;

insert into public.players (team_id, name, sort) values
  (1, 'Smith', 0), (1, 'Faison', 1), (1, 'Conklin', 2), (1, 'Schwartz', 3),
  (2, 'N.Willer', 0), (2, 'Z.Willer', 1), (2, 'Norton', 2), (2, 'Tarapchak', 3),
  (3, 'G.Sharer', 0), (3, 'W.Sharer', 1), (3, 'Palopoli', 2), (3, 'Cahan', 3),
  (4, 'Collins', 0), (4, 'Player 2', 1), (4, 'Player 3', 2), (4, 'Player 4', 3);

-- Referee can add and remove players (update was already allowed)
create policy "Referees add players" on public.players for insert to authenticated
  with check ((select public.is_referee()));
create policy "Referees remove players" on public.players for delete to authenticated
  using ((select public.is_referee()));

-- Team-level strokes per hole
create table public.team_scores (
  team_id smallint not null references public.teams (id) on delete cascade,
  hole smallint not null check (hole between 1 and 9),
  strokes smallint not null default 0 check (strokes >= 0),
  updated_at timestamptz not null default now(),
  primary key (team_id, hole)
);

-- The course
create table public.holes (
  number smallint primary key check (number between 1 and 9),
  name text not null,
  address text not null default '',
  drink text not null default 'TBD',
  rule text not null default '',
  badge text not null default ''
);

create table public.hole_notes (
  hole smallint primary key references public.holes (number) on delete cascade,
  note text not null default ''
);

alter table public.team_scores enable row level security;
alter table public.holes enable row level security;
alter table public.hole_notes enable row level security;

grant select on public.team_scores, public.holes to anon, authenticated;
grant insert, update, delete on public.team_scores to authenticated;
grant update on public.holes to authenticated;
grant select, insert, update on public.hole_notes to authenticated;

create policy "Anyone can read team scores" on public.team_scores for select to anon, authenticated using (true);
create policy "Referees insert team scores" on public.team_scores for insert to authenticated
  with check ((select public.is_referee()));
create policy "Referees update team scores" on public.team_scores for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));
create policy "Referees delete team scores" on public.team_scores for delete to authenticated
  using ((select public.is_referee()));

create policy "Anyone can read holes" on public.holes for select to anon, authenticated using (true);
create policy "Referees update holes" on public.holes for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));

create policy "Referees read hole notes" on public.hole_notes for select to authenticated
  using ((select public.is_referee()));
create policy "Referees insert hole notes" on public.hole_notes for insert to authenticated
  with check ((select public.is_referee()));
create policy "Referees update hole notes" on public.hole_notes for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));

alter publication supabase_realtime add table public.team_scores, public.holes, public.hole_notes;

insert into public.holes (number, name, address, drink, rule, badge) values
  (1, '102 S Elm', '102 S Elm St, Greenville NC', 'TBD', '', 'Tee Off'),
  (2, 'Christy''s Pub', 'The Grid, Greenville NC', 'Guinness',
      'Split the G gamble: split the G and you score 0. Miss it and you take however many sips it takes.', 'Split the G'),
  (3, 'Angus Grill', 'The Grid, Greenville NC', 'TBD',
      '3-person relay race per team. 1st place team takes 3 total strokes, 2nd takes 4, 3rd takes 5, and so on. We eat here.', 'Relay'),
  (4, '300 S Summit', '300 S Summit St, Greenville NC', 'TBD',
      'Individual race: one person per team.', 'Race'),
  (5, 'Dan''s', 'Greenville NC', 'TBD',
      'If there''s a cover charge, Judge Tolson picks a new spot.', ''),
  (6, 'Hardware Bar', 'Downtown Greenville NC', 'TBD',
      'No talking until you finish your drink.', ''),
  (7, 'Pitt Street Brewing', 'Pitt St, Downtown Greenville NC', 'TBD', '', ''),
  (8, 'Nash', 'Downtown Greenville NC', 'TBD', '', ''),
  (9, 'Fifth Street', 'Greenville NC', 'TBD', '', 'Final');

insert into public.hole_notes (hole, note) values
  (4, 'Betting: before the race, each team bets 1-5 strokes on who they think will finish LAST.');
