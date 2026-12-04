-- Rollback for 019_no_right_hand.sql
-- Why: restores the rules for holes 4, 5 and 7 as they were before 019.

update public.holes set rule = 'Order race: each team picks a running order. Runner #1 races the other teams'' #1s, then the #2s race, and so on. Strokes depend on your spot in the order and where you finish (see the table).' where number = 4;
update public.holes set rule = 'If there''s a cover charge, Judge Tolson picks a new spot.' where number = 5;
update public.holes set rule = '' where number = 7;
