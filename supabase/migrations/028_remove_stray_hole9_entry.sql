-- 028: remove a stray empty score
-- Why: a 0-stroke, 0-penalty entry for Smith on hole 9 was saved at 4:55 PM on game day,
-- before hole 1 was scored (most likely a +/− mis-tap on the scorecard). It made Black
-- look like it had reached hole 9. Zac's rule: no score more than one hole ahead.
-- Removing it changes no one's score: it was 0 strokes and 0 penalties.

delete from public.scores
where hole = 9 and strokes = 0 and penalties = 0
  and player_id = (select id from public.players where name = 'Smith');
