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
| `supabase/migrations/` | Database schema (tables, row level security, seed teams) |

## Accounts

There are two accounts in Supabase → Authentication → Users:

- `pubgolf-players@example.com`: the shared player login
- `pubgolf-referee@example.com`: the referee login (listed in `public.referees`, so only this account can write)

Change a password from the Supabase dashboard. Passwords are never stored in this repo.

## Run locally

Serve the folder with any static server, e.g. `npx http-server .`, and open the printed URL.

## Deploy (GitHub Pages)

Push to GitHub, then go to Settings → Pages → Deploy from branch → `main` / root.
