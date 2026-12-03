// Public client config. The publishable key is safe to ship in the browser;
// row level security in Supabase decides who can write.
const SUPABASE_URL = 'https://zqwwdpyhxmhmcmmsmnxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_gmM0Cx3i0PdG8FcIUu5Cvg_KzuRKg7I';

// Two shared accounts, created in Supabase → Authentication → Users.
// Only the referee email is listed in public.referees, so only it can edit scores.
const PLAYER_EMAIL = 'pubgolf-players@example.com';
const REFEREE_EMAIL = 'pubgolf-referee@example.com';
