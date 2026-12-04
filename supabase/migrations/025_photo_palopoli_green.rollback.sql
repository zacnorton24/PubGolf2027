-- Rollback for 025_photo_palopoli_green.sql
-- Why: goes back to Palopoli's original photo (purple polo).

update public.players set photo_url = 'assets/players/palopoli.jpg' where name = 'Palopoli';
