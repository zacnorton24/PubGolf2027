-- 013: roster change
-- Why: Collins and Henry move from Purple to the Reserve team (not scored), and Lee
-- joins Black.

update public.players set team_id = 5,
  sort = (select coalesce(max(sort), -1) + 1 from public.players where team_id = 5)
where name = 'Collins';
update public.players set team_id = 5,
  sort = (select coalesce(max(sort), -1) + 1 from public.players where team_id = 5)
where name = 'Henry';

insert into public.players (team_id, name, sort)
values (1, 'Lee', (select coalesce(max(sort), -1) + 1 from public.players where team_id = 1));
