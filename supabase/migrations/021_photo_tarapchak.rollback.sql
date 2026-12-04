-- Rollback for 021_photo_tarapchak.sql
-- Why: puts Tarapchak back to the blank profile picture.

update public.players set photo_url = null where name = 'Tarapchak';
