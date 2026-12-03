-- Rollback for 002_set_referee_email.sql
-- Why: puts back the placeholder referee email. After this, referee@pubgolf.com can no longer edit scores.

delete from public.referees where email = 'referee@pubgolf.com';
insert into public.referees (email) values ('pubgolf-referee@example.com') on conflict do nothing;
