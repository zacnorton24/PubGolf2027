-- Rollback for 028_remove_stray_hole9_entry.sql
-- Why: puts the empty Smith / hole 9 entry back exactly as it was.

insert into public.scores (player_id, hole, strokes, penalties, updated_at)
select id, 9, 0, 0, '2026-12-04 21:55:39.648+00' from public.players where name = 'Smith'
on conflict (player_id, hole) do nothing;
