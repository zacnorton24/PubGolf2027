-- Rollback for 014_photos_clemmons_wsharer.sql
-- Why: puts Clemmons and W.Sharer back to the blank profile picture.

update public.players set photo_url = null where name in ('Clemmons', 'W.Sharer');
