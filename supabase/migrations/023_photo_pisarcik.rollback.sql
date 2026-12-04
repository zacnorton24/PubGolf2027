-- Rollback for 023_photo_pisarcik.sql
-- Why: puts Pisarcik back to the blank profile picture.

update public.players set photo_url = null where name = 'Pisarcik';
