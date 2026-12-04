-- Rollback for 015_photo_faison.sql
-- Why: puts Faison back to the blank profile picture.

update public.players set photo_url = null where name = 'Faison';
