-- Rollback for 024_photo_conklin.sql
-- Why: puts Conklin back to the blank profile picture.

update public.players set photo_url = null where name = 'Conklin';
