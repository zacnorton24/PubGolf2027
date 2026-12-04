-- 026: team penalties
-- Why: the referee can give a whole team a penalty stroke on a hole (a + button next to
-- Team strokes on the scorecard). Counted in the hole total and the team total, kept
-- separate from team strokes (relay placings, bets) so it's clear what each stroke was for.

alter table public.team_scores add column penalties smallint not null default 0 check (penalties >= 0);
