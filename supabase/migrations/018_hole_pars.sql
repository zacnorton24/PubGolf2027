-- 018: par for every hole
-- Why: hole 1 (the 40 oz) is a par 4; holes 2-9 are par 2. The app shows par on each
-- hole and how each player stands against par (E, +3, -1).

alter table public.holes add column par smallint not null default 2 check (par > 0);
update public.holes set par = 4 where number = 1;
