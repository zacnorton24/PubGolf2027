-- Rollback for 005_set_drinks_and_bar_names.sql
-- Why: puts drinks back to TBD (Guinness on hole 2 stays, it was set in 004) and restores
-- the hole 5 and 9 names. Overwrites any edits the referee made to these fields since.

update public.holes set drink = 'TBD' where number in (1, 3, 4, 5, 6, 7, 8, 9);
update public.holes set name = 'Dan''s' where number = 5;
update public.holes set name = 'Fifth Street', rule = '' where number = 9;
