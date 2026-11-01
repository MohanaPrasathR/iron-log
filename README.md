# Iron Log

A gym tracker that remembers what you lifted last time. Pick the muscles you are training today, get your exercises pre-filled with last session's weights, tick sets as you go, and add weight with one tap. Tracks progress (estimated 1RM, personal records), straps / wrist wraps, a rest stopwatch, and next-day soreness check-ins. It can also import messy gym notes from Google Keep (Takeout) and turn them into a clean history.

Local-first: every user's data stays in their own browser (IndexedDB). No backend yet.

## Run locally

```
node serve.js        # http://localhost:5173
```

## Build / deploy

```
node tools/build.mjs     # writes ../dist: single-file pages + a static site + zip
```

Any static host works (Netlify, Vercel, Cloudflare Pages, GitHub Pages). Publish the `public-site` folder.

## Layout

| File | What it does |
| --- | --- |
| `parser.js` | Reads free-form workout notes (many formats) into structured sessions |
| `core.js` | Storage, exercise grouping, progress analytics, muscle groups, starter library, soreness, charts |
| `app.js` | Screens: Today, Progress, Exercises, Log, Manage |
| `tools/build-seed.mjs` | Optional: turns a Google Keep Takeout folder into bundled data (`data/`, git-ignored) |

## Roadmap to a paid product

1. Free launch: get real users, fix what they hit.
2. Accounts and cloud sync (e.g. Supabase auth + Postgres) so history survives phone changes.
3. Subscriptions (e.g. Stripe): free = log + Today planner; paid = synced history, full charts, notes import, smarter progression and recovery suggestions.
4. Native wrapper (Capacitor) for the app stores; coach / sharing features.

## Privacy note

Never commit personal workout data. `data/` and `my-private/` are git-ignored on purpose.
