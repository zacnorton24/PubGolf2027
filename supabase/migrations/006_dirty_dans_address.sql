-- 006: set the address for hole 5 (Dirty Dan's)
-- Why: it only said "Greenville NC" after 004/005.

update public.holes set address = '110 E 4th St, Downtown Greenville NC 27858' where number = 5;
