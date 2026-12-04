# Greenville Pub Golf 2026

Course guide, live leaderboard, and referee scorecard for pub golf night. It's a static site (no build step) backed by Supabase.

- **Players** sign in with one shared password and can view everything.
- **The referee** signs in with their own password and gets the **Scorecard** tab to enter strokes and penalties per player, per hole. They can also rename players and mark Lifeline / DQ.
- The leaderboard updates live for everyone.

## Files

| File | What it is |
|---|---|
| `index.html` | Page markup (course, map, rules, teams, leaderboard, scorecard) |
| `styles.css` | All styles |
| `course.js` | Hole data, hole detail popup, tab switching |
| `app.js` | Supabase sign-in, live data, leaderboard, scorecard |
| `config.js` | Supabase URL, publishable key, and the two account emails |
| `supabase/migrations/` | Every database change as numbered SQL (see below) |

## Database changes

Each change is a numbered file in `supabase/migrations/`, run by hand in Supabase → SQL Editor:

- `NNN_name.sql` makes the change. A note at the top says why.
- `NNN_name.rollback.sql` undoes it.

Numbers only go up. Never re-run a file that has already been applied. Files with `password` in the name stay out of git because the repo is public. They exist only on the machine that made them.

## Accounts

There are two accounts in Supabase → Authentication → Users:

- `player@pubgolf.com`: the shared player login
- `referee@pubgolf.com`: the referee login (listed in `public.referees`, so only this account can write)

Change a password from the Supabase dashboard. Passwords are never stored in this repo.

## Photo credits

- Hole photos for Christy's, Hardware, Pitt Street Brewing and Nash come from each business's own website and are credited on the card.
- `assets/holes/golf-hole.jpg`, the stand-in for holes without their own photo, is ["Sunny day on the green…"](https://commons.wikimedia.org/wiki/File:DZ6_2525_Sunny_day_on_the_green_a_yellow_flag_flutters_as_golfers_line_up_their_next_putt.jpg) by PattayaPatrol, licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). It's resized here and keeps that licence. The credit on the card must stay.

## Run locally

Serve the folder with any static server, e.g. `npx http-server .`, and open the printed URL.

## Deploy (GitHub Pages)

Push to GitHub, then go to Settings → Pages → Deploy from branch → `main` / root.
