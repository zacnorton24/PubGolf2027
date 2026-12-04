-- 012: referee photo uploads + hole 1 and Hardware rules
-- Why:
--   * The referee can add or change a player's photo from the Manage tab (pick, crop,
--     save). Photos go in a public storage bucket so everyone can see them; only the
--     referee can upload, replace or delete. The app shrinks each photo to a 320px JPEG
--     before uploading, so the 2 MB limit is just a safety net.
--   * Hole 1: a teammate has to feed you your beer.
--   * Hardware (hole 6): no talking until your beer is finished.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Referees read player photos" on storage.objects for select to authenticated
  using (bucket_id = 'player-photos' and (select public.is_referee()));
create policy "Referees upload player photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and (select public.is_referee()));
create policy "Referees replace player photos" on storage.objects for update to authenticated
  using (bucket_id = 'player-photos' and (select public.is_referee()))
  with check (bucket_id = 'player-photos' and (select public.is_referee()));
create policy "Referees delete player photos" on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and (select public.is_referee()));

update public.holes set rule = 'Your teammate must feed you your beer — no using your own hands.' where number = 1;
update public.holes set rule = 'No talking until your beer is finished.' where number = 6;
