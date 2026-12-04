-- 014: profile photos for Clemmons and W.Sharer
-- Why: photos supplied by Zac (IMG_2151 → Clemmons, IMG_2150 → W.Sharer), cropped to
-- assets/players/. C.Ragen's photo (assets/players/cragen.jpg) is ready but waits until
-- there is a player of that name.

update public.players set photo_url = 'assets/players/clemmons.jpg' where name = 'Clemmons';
update public.players set photo_url = 'assets/players/wsharer.jpg' where name = 'W.Sharer';
