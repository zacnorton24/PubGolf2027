-- Rollback for 017_respell_ragan.sql
-- Why: restores the 016 spelling.

update public.players set name = 'G.Ragen' where name = 'G.Ragan';
update public.players set name = 'C.Ragen' where name = 'C.Ragan';
