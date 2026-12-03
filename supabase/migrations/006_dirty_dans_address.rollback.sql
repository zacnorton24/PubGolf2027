-- Rollback for 006_dirty_dans_address.sql
-- Why: puts hole 5's address back to the placeholder.

update public.holes set address = 'Greenville NC' where number = 5;
