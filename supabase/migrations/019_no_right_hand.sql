-- 019: no drinking with your right hand at 300 S Summit, Dirty Dan's and Pitt Street
-- Why: new house rule for holes 4, 5 and 7, added in front of each hole's existing rule.

update public.holes set rule = 'No drinking with your right hand. ' || rule where number = 4;
update public.holes set rule = 'No drinking with your right hand. ' || rule where number = 5;
update public.holes set rule = 'No drinking with your right hand.' where number = 7;
