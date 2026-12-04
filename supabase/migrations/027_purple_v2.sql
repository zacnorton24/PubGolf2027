-- 027: Purple V2 team
-- Why: a second purple team, "Purple V2", with Collins, Clark, Henry and Spivey. It's
-- scored like the other teams and gets a lighter purple so it's easy to tell apart from
-- Purple (Clemmons, Pisarcik, G.Ragan, C.Ragan), which is unchanged. Collins and Henry move
-- from Reserve; Clark and Spivey are new players. Schwartz stays on Reserve.

insert into public.teams (id, name, color, reserve) values (6, 'Purple V2', '#9b6dd6', false);

update public.players set team_id = 6, sort = 0 where name = 'Collins';
update public.players set team_id = 6, sort = 2 where name = 'Henry';
insert into public.players (team_id, name, sort) values (6, 'Clark', 1), (6, 'Spivey', 3);
