-- Rollback for 008_player_photos.sql
-- Why: removes the photo column. Everyone shows the blank profile picture again.
-- (The site still works without the column.)

alter table public.players drop column if exists photo_url;
