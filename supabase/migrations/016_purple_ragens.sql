-- 016: G.Ragen and C.Ragen join Purple
-- Why: Purple was down to two players (Clemmons, Pisarcik). C.Ragen gets the photo that
-- was staged in 014 (assets/players/cragen.jpg).

insert into public.players (team_id, name, sort, photo_url) values
  (4, 'G.Ragen', (select coalesce(max(sort), -1) + 1 from public.players where team_id = 4), null),
  (4, 'C.Ragen', (select coalesce(max(sort), -1) + 2 from public.players where team_id = 4), 'assets/players/cragen.jpg');
