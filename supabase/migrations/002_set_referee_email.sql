-- Why: the referee and player accounts were created in the Supabase dashboard as
-- referee@pubgolf.com and player@pubgolf.com, not the placeholder emails the first
-- migration assumed. Only emails in public.referees can edit scores, so swap the
-- placeholder for the real referee account. The player account stays read-only.

delete from public.referees where email = 'pubgolf-referee@example.com';
insert into public.referees (email) values ('referee@pubgolf.com') on conflict do nothing;
