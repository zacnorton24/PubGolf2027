-- 008: player profile photos
-- Why: players get a profile photo beside their name. The photo belongs to the player
-- (not the team), so it follows them if the referee moves them. Players without a photo
-- show a blank profile picture.

alter table public.players add column photo_url text;

update public.players set photo_url = 'assets/players/norton.jpg' where name = 'Norton';
update public.players set photo_url = 'assets/players/palopoli.jpg' where name = 'Palopoli';
update public.players set photo_url = 'assets/players/smith.jpg' where name = 'Smith';
