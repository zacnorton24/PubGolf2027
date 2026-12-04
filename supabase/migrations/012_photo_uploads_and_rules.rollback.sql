-- Rollback for 012_photo_uploads_and_rules.sql
-- Why: removes referee photo uploads and restores the old hole 1 and Hardware rules.
-- Before running: empty the player-photos bucket (Supabase → Storage → player-photos →
-- select all → Delete). Supabase won't drop a bucket that still has files, and players
-- whose photo was uploaded will show the blank picture afterwards.

update public.players set photo_url = null where photo_url like '%/player-photos/%';

drop policy if exists "Referees read player photos" on storage.objects;
drop policy if exists "Referees upload player photos" on storage.objects;
drop policy if exists "Referees replace player photos" on storage.objects;
drop policy if exists "Referees delete player photos" on storage.objects;
delete from storage.buckets where id = 'player-photos';

update public.holes set rule = '' where number = 1;
update public.holes set rule = 'No talking until you finish your drink.' where number = 6;
