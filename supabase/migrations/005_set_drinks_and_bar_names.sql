-- 005: set the drink for every hole and the final names for holes 5 and 9
-- Why: drinks were TBD after 004. Hole 5 is Dirty Dan's and hole 9 is 5th Street Brewery.
-- Hole 9's drink is picked by a team, so the rule explains who picks.

update public.holes set drink = 'Miller 40 oz' where number = 1;
update public.holes set drink = 'Guinness' where number = 2;
update public.holes set drink = 'Tap beer (judge''s pick)' where number = 3;
update public.holes set drink = 'Coors Light' where number = 4;
update public.holes set name = 'Dirty Dan''s', drink = 'Busch' where number = 5;
update public.holes set drink = 'Tap beer (judge''s pick)' where number = 6;
update public.holes set drink = 'Tap beer (judge''s pick)' where number = 7;
update public.holes set drink = 'Blue Moon' where number = 8;
update public.holes set
  name = '5th Street Brewery',
  drink = 'Picked by a team (see rule)',
  rule = 'Drink pick: the lowest-placed team within 5 strokes of the leader chooses the drink. If no team is within 5 strokes, the 2nd-place team chooses.'
where number = 9;
