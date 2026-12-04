-- Rollback for 016_purple_ragens.sql
-- Why: removes G.Ragen and C.Ragen (and any scores they have).

delete from public.players where name in ('G.Ragen', 'C.Ragen');
