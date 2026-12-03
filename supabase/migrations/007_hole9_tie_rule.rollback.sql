-- Rollback for 007_hole9_tie_rule.sql
-- Why: restores hole 9's name and rule to the 005 version (5th Street Brewery, no tie clause).

update public.holes set
  name = '5th Street Brewery',
  rule = 'Drink pick: the lowest-placed team within 5 strokes of the leader chooses the drink. If no team is within 5 strokes, the 2nd-place team chooses.'
where number = 9;
