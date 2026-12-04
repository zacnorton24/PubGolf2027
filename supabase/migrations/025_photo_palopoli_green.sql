-- 025: new profile photo for Palopoli
-- Why: replaced with a photo in the green polo to match his team (Green). Saved under a
-- new file name so phones don't keep showing the cached old photo.

update public.players set photo_url = 'assets/players/palopoli-2.jpg' where name = 'Palopoli';
