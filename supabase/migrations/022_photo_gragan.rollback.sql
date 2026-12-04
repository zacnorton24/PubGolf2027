-- Rollback for 022_photo_gragan.sql
-- Why: puts G.Ragan back to the blank profile picture.

update public.players set photo_url = null where name = 'G.Ragan';
