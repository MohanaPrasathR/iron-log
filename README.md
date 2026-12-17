# LastSet

**Beat your last set.** A gym tracker that remembers what you lifted last time, works out which workout is next, and shows your progress without digging through notes.

Live app: **https://lastset.pages.dev** (works on any phone; add it to your home screen)

## What it does

**First launch**
- A short welcome for new accounts: name, age, weight and height; gym experience (beginner 0–1 year, intermediate 2–5 years, advanced 5+ years), days a week and time per workout; then body type (ectomorph, mesomorph or endomorph, each shown as a figure).
- From those answers it builds a **weekly plan** (full body, upper/lower, push/pull/legs or a body-part split), with the right number of exercises for the time you have, and sets, reps and rest for your level and build. Today shows the next day of the plan until your own history takes over.
- **Tap a muscle group on the body** (front and back) to start a workout: Chest, Back, Shoulders, Arms, Legs or Abs. The exercises appear and the screen glides down to them.
- **Muscle guide** (Manage → Settings): 26 individual muscles, from serratus and rotator cuff to erectors and tibialis, each with exercises.

**Today screen**
- **Up next:** predicts today's workout from your own history. It learns the order you rotate through your day types (for example Legs → Back → Shoulders + Chest → Arms → Neck + Abs) and spots A/B versions of the same day, so it suggests the version you didn't do last time. One tap loads it; "Other version" swaps it.
- Every exercise comes pre-filled with the weights and reps from last time. Use − / + to add weight, or "+2.5 all" for every set at once.
- Tick each set, or **Tick all sets** for the whole exercise. A finished exercise folds into a one-line summary.
- **Rest stopwatch**: appears once you tick your first set (it starts then), and keeps time through a locked screen or a reload.
- Straps and wrist wraps on each set, carried over from the same set last time.
- Next-day **soreness check-in** (feeling it the next day means the session did its job).

**Progress**
- Estimated 1RM, top weight, volume and best reps per exercise, with personal records marked.
- Consistency heatmap, workouts per month, week streak, most improved lifts.
- Full log of every workout day, searchable, and editable line by line.

**Your data**
- Sign in with Google: workouts back up to your account automatically and come back on a new phone. Works offline and syncs when you're back online.
- Import years of messy gym notes from Google Keep (Takeout). The parser reads many free-form formats and fixes date typos.
- Download a backup file or CSV at any time; delete your account and all data from the app.
- Black & gold theme, or Light.

## How the prediction works

All in [`core.js`](core.js), no server and nothing hard-coded to one split:

1. Recent workouts (last 240 days) are grouped into **day types** by how many exercises they share, with loose name matching ("W Pullups" and "Pull upsW ws" count as the same lift) plus their muscle groups.
2. The app learns **what usually follows** the day type you did last, weighting recent weeks more, and adds a bonus for the day type you've gone longest without.
3. Inside a day type, it checks whether you **alternate between two versions** (the workout two sessions ago looks more like the next one than the last one does). If so it suggests the other version; otherwise it repeats your latest one.

Back-tested on 6 months of real training: it picked the right day type 84% of the time.

### Today's target (progressive overload)

Each exercise also gets a target weight × reps for today ([`liftTarget`](core.js)):

1. Your recent sessions are reduced to one estimated 1RM each (Epley: weight × (1 + reps/30), best working set).
2. **Your rep range and usual weight jump** are read from your own history, not preset.
3. **Double progression** picks the target: one more rep at the same weight; get every set to the top of your range; or, once you reach it, add your usual jump with reps set so the estimated 1RM stays realistic.
4. **Breaks** are judged against how often you normally do that exercise (2.5× your usual gap means ease back in; a long break means about 10% lighter).
5. A **recency-weighted linear trend** (half-life 42 days) gives the "up x kg a month" figure and the dashed line on the chart, and flags a **plateau** when there's been no new best in 5 sessions.

Back-tested on 503 exercise sessions since June: you met or beat the target 57% of the time (hard but reachable), and half the targets were within 5% of what you actually lifted. For today's strength, a blend of your last session and the median of your last three beat 12 other estimators, including Holt smoothing and the trend line itself (9.3% error vs 9.7% for "same as last time").

## Tech

- Plain JavaScript, HTML and CSS. No framework and no build step.
- Installable web app with offline support (service worker, IndexedDB).
- Sign-in and backup: [Supabase](https://supabase.com) (Google sign-in, one row of JSON per user, protected by row level security so each person can only read and write their own data).
- Hosting: Cloudflare Pages, deployed automatically on every push to `main`.

## Run it locally

```
node serve.js        # then open http://localhost:5173
```

On Windows you can double-click `start.bat`.

- **Without sign-in:** delete or empty `config.js`. The app then runs local-only and keeps everything in the browser.
- **With your own sign-in:** create a Supabase project, enable the Google provider, run the SQL below, then put your project URL and *publishable* key in `config.js`. Add your local and hosted addresses to the project's redirect URLs.

<details>
<summary>Database setup (Supabase SQL)</summary>

```sql
create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;

create policy "own rows select" on public.user_data for select to authenticated using (auth.uid() = user_id);
create policy "own rows insert" on public.user_data for insert to authenticated with check (auth.uid() = user_id);
create policy "own rows update" on public.user_data for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows delete" on public.user_data for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.user_data to authenticated;
revoke all on public.user_data from anon;

-- lets a signed-in person delete their own account (and, via cascade, their data)
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = public, auth
as $$ delete from auth.users where id = auth.uid(); $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
```
</details>

## Deploy

Any static host works. On Cloudflare Pages: framework *None*, no build command, output directory = the repository root.

`node tools/build.mjs` also produces single-file versions of the app and a zipped static site in `../dist`.

## Project layout

| File | What it does |
| --- | --- |
| `index.html` | App shell: top bar, bottom navigation, rest timer tray |
| `app.js` | Screens: welcome, body map, Today, Progress, Exercises, Log, Manage, sign-in |
| `body.js` | Muscle-map mannequin, body-type figures, starter exercises for every muscle |
| `core.js` | Storage and sync merge, exercise grouping, progress stats, muscle groups, workout prediction, soreness, charts |
| `parser.js` | Reads free-form workout notes (many formats) into structured workouts |
| `cloud.js` | Google sign-in through Supabase, automatic backup and sync |
| `config.js` | Public Supabase project URL and publishable key (safe to publish: the database rules do the protecting) |
| `styles.css` | Black & gold and Light themes |
| `sw.js` | Offline support |
| `privacy.html` | Privacy policy shown in the app |
| `tools/build.mjs` | Builds single-file pages and a static site |
| `tools/build-seed.mjs` | Turns a Google Keep Takeout folder into bundled data for local use (`data/`, git-ignored) |

## Status

Google sign-in is still in Google's testing mode, so only invited accounts can sign in for now.

## Privacy

Workouts belong to the person who logged them. Personal workout data is never committed to this repository: `data/` and `my-private/` are git-ignored on purpose. See the [privacy policy](privacy.html).

## License

[MIT](LICENSE) © 2026 Mohana Prasath R. You're free to use, copy, change and share the code, including commercially, as long as the copyright notice stays with it.
