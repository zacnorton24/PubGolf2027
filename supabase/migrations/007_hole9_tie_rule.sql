-- 007: hole 9 is named "5th Street" and its drink pick gets a tie rule
-- Why: the name is just "5th Street" (005 called it 5th Street Brewery), and if teams are
-- tied for the picking spot, nobody picks and the referee decides.
-- Run after 005 (which wrote the first version of this rule).

update public.holes set
  name = '5th Street',
  rule = 'Drink pick: the lowest-placed team within 5 strokes of the leader chooses the drink. If no team is within 5 strokes, the 2nd-place team chooses. If there''s a tie, the referee decides.'
where number = 9;
