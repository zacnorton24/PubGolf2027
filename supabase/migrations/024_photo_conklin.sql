-- 024: profile photo for Conklin
-- Why: photo supplied by Zac (screenshot of a round profile picture), cropped around the
-- face to assets/players/conklin.jpg.

update public.players set photo_url = 'assets/players/conklin.jpg' where name = 'Conklin';
