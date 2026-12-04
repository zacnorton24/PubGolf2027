-- 017: spelling fix
-- Why: the names added in 016 are spelled Ragan, not Ragen.

update public.players set name = 'G.Ragan' where name = 'G.Ragen';
update public.players set name = 'C.Ragan' where name = 'C.Ragen';
