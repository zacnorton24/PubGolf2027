-- Rollback for 020_hole_photos.sql
-- Why: removes hole photos. Photos the referee uploaded stay in the player-photos bucket
-- (under holes/) until deleted from Supabase → Storage.

alter table public.holes
  drop column if exists photo_url,
  drop column if exists photo_credit,
  drop column if exists backup_photo_url;
