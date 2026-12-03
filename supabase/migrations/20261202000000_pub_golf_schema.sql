-- Pub Golf scoring schema
-- Anyone can read (live leaderboard). Only referees (emails listed in public.referees) can write.

create table public.teams (
  id smallint primary key,
  lifeline_used boolean not null default false,  -- Last Place Lifeline: -5 strokes
  disqualified boolean not null default false
);

create table public.players (
  id smallint generated always as identity primary key,
  team_id smallint not null references public.teams (id) on delete cascade,
  name text not null,
  sort smallint not null default 0
);
create index players_team_id_idx on public.players (team_id);

create table public.scores (
  player_id smallint not null references public.players (id) on delete cascade,
  hole smallint not null check (hole between 1 and 9),
  strokes smallint not null default 0 check (strokes >= 0),
  penalties smallint not null default 0 check (penalties >= 0),
  updated_at timestamptz not null default now(),
  primary key (player_id, hole)
);

create table public.referees (
  email text primary key
);

-- Email comes from the auth server's JWT claim (not user_metadata), so it can't be spoofed.
create function public.is_referee()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.referees r
    where r.email = lower((select auth.jwt() ->> 'email'))
  );
$$;

alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.scores enable row level security;
alter table public.referees enable row level security;

grant select on public.teams, public.players, public.scores to anon, authenticated;
grant insert, update, delete on public.teams, public.players, public.scores to authenticated;
grant select on public.referees to authenticated;

create policy "Anyone can read teams" on public.teams for select to anon, authenticated using (true);
create policy "Referees update teams" on public.teams for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));

create policy "Anyone can read players" on public.players for select to anon, authenticated using (true);
create policy "Referees update players" on public.players for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));

create policy "Anyone can read scores" on public.scores for select to anon, authenticated using (true);
create policy "Referees insert scores" on public.scores for insert to authenticated
  with check ((select public.is_referee()));
create policy "Referees update scores" on public.scores for update to authenticated
  using ((select public.is_referee())) with check ((select public.is_referee()));
create policy "Referees delete scores" on public.scores for delete to authenticated
  using ((select public.is_referee()));

create policy "Users see their own referee row" on public.referees for select to authenticated
  using (email = lower((select auth.jwt() ->> 'email')));

-- Live leaderboard updates
alter publication supabase_realtime add table public.teams, public.players, public.scores;

-- Seed the lineup
insert into public.teams (id) values (1), (2), (3), (4), (5);
insert into public.players (team_id, name, sort) values
  (1, 'Nick', 0), (1, 'Zac', 1),
  (2, 'Zach', 0), (2, 'Kyle', 1),
  (3, 'Austin', 0), (3, 'Wade', 1),
  (4, 'Garrett', 0), (4, 'TBD', 1),
  (5, 'Spencer', 0), (5, 'Winston', 1);
