# LastSet

**Beat your last set.** A gym tracker that remembers what you lifted last time, works out which workout is next, and shows your progress without digging through notes.

Live app: **https://lastset.pages.dev** · Download page: **https://lastset.pages.dev/get** (Android, iPhone and computers, no app store needed)

<p>
<img src="shots/app-today.webp" width="200" alt="Today: the body coloured by how fresh each muscle is, and what to train next">
<img src="shots/app-workout.webp" width="200" alt="Workout: a table of sets with last time beside each one, and a rest timer">
<img src="shots/app-progress.webp" width="200" alt="Progress: estimated 1RM over time with personal records marked">
</p>

## What it does

**First launch**
- **Opening:** an athlete (the app's own 3D body) presses a barbell overhead; it locks out exactly where the logo sits, turns into the logo, and the app opens in a circle from it: the sign-in screen, or the logo at the top of Today. About 2 seconds, once per launch; a tap skips it. It checks how fast the phone draws it first, and skips it on phones that would stutter, with "reduce motion" on, or when switched off (Settings → Play the opening animation; Watch it plays it again).
- A short welcome for new accounts: name, age, weight and height; gym experience (beginner 0–1 year, intermediate 2–5 years, advanced 5+ years), days a week and time per workout; then body type (ectomorph, mesomorph or endomorph, each shown as a figure).
- From those answers it builds a **weekly plan** (full body, upper/lower, push/pull/legs or a body-part split), with the right number of exercises for the time you have, and sets, reps and rest for your level and build. Today shows the next day of the plan until your own history takes over.
- **Muscle guide** (Manage → Settings): 26 individual muscles, from serratus and rotator cuff to erectors and tibialis, each with exercises.

**Today**
- **Recovery map:** your body in 3D, front and back, standing relaxed, with every muscle modelled (chest, six-pack, delts, lats, quads, calves) and coloured by how fresh it is (teal fresh, amber recovering, coral tired), with the number beside it. Freshness comes from the days since you trained a muscle (big groups need about 3 days, smaller ones 2) and how sore you said it was. Tap muscles on the body to build your own workout.
- **Up next:** predicts today's workout from your own history. It learns the order you rotate through your day types (for example Legs → Back → Shoulders + Chest → Arms → Neck + Abs) and spots A/B versions of the same day, so it suggests the version you didn't do last time. New accounts get the next day of their plan.
- **Tips from your log:** today's target on your main lift, muscles that still need rest, lifts that have stalled, new records.
- **This week** at a glance, with your week streak, and a next-day **soreness check-in**.

**Workout** (full screen, from Start to Finish)
- A table of sets with **last time beside each one**. Weights and reps are already filled in: tap − / + or type, then tick.
- **Today's target** for every exercise, filled in with one tap, worked out from your own progress.
- **Rest timer** that starts when you tick a set, shows the rest to aim for, and keeps time through a locked screen. The screen stays on while you train.
- **Focus mode:** one set fills the screen, with numbers and buttons big enough to use mid-workout.
- Straps and wrist wraps on each set, add or remove sets (with Undo), units per exercise, move or remove exercises, search your own exercises or add new ones.
- Look anything up while you train: a Resume bar waits on every other screen. Finish shows sets, weight lifted, time and new records.

**Progress**
- Estimated 1RM, top weight, volume and best reps per exercise, with personal records marked.
- Workouts in the last 30 days against the 30 before, consistency heatmap, week streak, most improved lifts. Exercises filtered by muscle.
- Full log of every workout day, searchable, and editable line by line.

**Your data**
- Sign in with your mobile number (a 6-digit code by SMS) or with Google: workouts back up to your account automatically and come back on a new phone. Works offline and syncs when you're back online.
- Import years of messy gym notes from Google Keep (Takeout). The parser reads many free-form formats and fixes date typos.
- Download a backup file or CSV at any time; delete your account and all data from the app.
- Two looks: light (white and coral, the default) and dark (navy and coral). Settings → Appearance: Light, Dark or System (follows the phone).
- Exercise names in any language and alphabet (Tamil, Hindi, Russian...) are kept apart and searchable.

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
- Installable web app that works offline (service worker, IndexedDB). It always opens from the copy on the phone, so it starts at once even on gym wifi that never answers; a newer version is downloaded in the background, all files or none, and switches over by itself. [`install.js`](install.js) offers the browser's one-tap install where there is one, and the two share-menu steps on iPhone; the [download page](get.html) does the same for new people, with a QR code on computers.
- Sign-in and backup: [Supabase](https://supabase.com) (Google sign-in, one row of JSON per user, protected by row level security so each person can only read and write their own data).
- Hosting: Cloudflare Pages, deployed automatically on every push to `main`; copies on Vercel (`lastset-rho.vercel.app`, the address the Android app opens) and Netlify.
- Google Play: [`android/`](android) is a small Android app (a Trusted Web Activity) that opens the website full screen. `node tools/build-android.mjs` builds the signed `LastSet.aab` for Play Console and `LastSet.apk` to try on a phone; the signing key stays outside the project.

## Run it locally

```
node serve.js        # then open http://localhost:5173
```

On Windows you can double-click `start.bat`.

### Checks and pictures

They run a private copy of the site in headless Edge (or Chrome: set `BROWSER` to its `.exe`) with made-up workouts, sign-in off and nothing sent anywhere:

```
node tools/smoke.mjs   # about 150 checks: a new and a regular user, odd input, weak phones, sign-in and backup against a pretend cloud, offline and updates, the opening
node tools/check.mjs   # every screen, light and dark, three sizes: contrast, overflow, tap sizes, labels, errors
node tools/shots.mjs   # retakes shots/ (install sheet, download page, share image); "shots store" makes store/
```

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
| `index.html` | App shell: top bar, bottom navigation, rest bar, resume bar |
| `get.html`, `get.js` | The download page: install button, steps for each device, QR code |
| `install.js` | What this browser can do about installing, the steps for each device, sharing |
| `intro.js` | Decides whether the opening animation plays (once per launch, not with reduce motion or when switched off) and covers the app until it starts; leaves what happened on `<html data-intro>` |
| `launch3d.js` | The opening animation in 3D: the athlete with its bones, the barbell, the press as a function of time, the hand-over to the app's logo |
| `app.js` | Screens: welcome, Today, workout, focus, Progress, Exercises, Log, Manage, sign-in |
| `body.js` | Muscle-map mannequin, body-type figures, starter exercises for every muscle |
| `diet.js` | Diet: a daily calorie and protein target (Mifflin-St Jeor, your training days, your goal), a food diary by meal, foods of your own |
| `foods.json` | The food list for Diet, built by `tools/build-foods.mjs` from USDA FoodData Central (SR Legacy, public domain) |
| `measure.js` | Body: weight and tape measurements over time (synced), progress photos (kept only on the phone) |
| `routines.js` | Routines in folders: save a workout, start it again in one tap |
| `body3d.js` | The 3D figures: the anatomy figure for the recovery map and muscle picker (tap a muscle), turning intro figure, body-type mannequins, muscle-definition shading |
| `models/muscles.bin` | The anatomy figure (every muscle and bone you can see), built by `tools/build-muscles.mjs` from Z-Anatomy; CC BY-SA 4.0, see `models/LICENSE-muscles.md` |
| `models/body.bin`, `models/skin.bin` | The 3D body data, built and posed by `tools/build-body.mjs` from MakeHuman, and its bones (for the opening) |
| `credits.html` | Credits for the anatomy figure, the body, three.js and the fonts |
| `vendor/three.module.min.js` | three.js, for the 3D body and the opening |
| `core.js` | Storage and sync merge, exercise grouping, progress stats, muscle groups, workout prediction, soreness, charts |
| `parser.js` | Reads free-form workout notes (many formats) into structured workouts |
| `cloud.js` | Sign-in (mobile number or Google) through Supabase, automatic backup and sync |
| `config.js` | Public Supabase project URL and publishable key (safe to publish: the database rules do the protecting) |
| `styles.css` | The look: dark and light modes (navy, coral, teal), Space Grotesk and Manrope fonts |
| `theme.js` | Picks light or dark before the page paints (System, Light or Dark from Settings) |
| `fonts/` | Space Grotesk and Manrope (woff2, served from the app itself so they work offline) |
| `sw.js` | Offline support and updates |
| `privacy.html` | Privacy policy shown in the app |
| `tools/build.mjs` | Builds single-file pages and a static site |
| `tools/smoke.mjs`, `tools/check.mjs`, `tools/shots.mjs` | Tests and pictures (above); `harness.mjs` runs the browser, `sample-seed.mjs` makes up the workouts |
| `tools/make-qr.py` | The QR code for the download page, read back to check it |
| `android/`, `tools/build-android.mjs` | The Google Play app and its signed build |
| `shots/` | App pictures for the install sheet, the download page and shared links (made-up workouts) |
| `store/` | Google Play listing text and graphics |
| `tools/build-seed.mjs` | Turns a Google Keep Takeout folder into bundled data for local use (`data/`, git-ignored) |

## Status

Google sign-in is still in Google's testing mode, so only invited accounts can sign in for now. Sign-in by mobile number needs a text-message service before it can send codes to real phones. The Play Store app is built and signed; publishing it needs a Play developer account and a closed test first (see [`store/listing.md`](store/listing.md)).

## Privacy

Workouts belong to the person who logged them. Personal workout data is never committed to this repository: `data/` and `my-private/` are git-ignored on purpose. See the [privacy policy](privacy.html).

## License

[MIT](LICENSE) © 2026 Mohana Prasath R. You're free to use, copy, change and share the code, including commercially, as long as the copyright notice stays with it.

### Third-party assets

- **Anatomy figure:** [Z-Anatomy](https://github.com/LluisV/Z-Anatomy) (3D models and anatomy by Kousaku Okubo and Gauthier Kervyn), CC BY-SA 4.0, based on BodyParts3D (DBCLS), CC BY 4.0. `tools/build-muscles.mjs` keeps the muscles and bones that show, simplifies them and labels the muscle groups into `models/muscles.bin`, which stays under **CC BY-SA 4.0** (not MIT); see `models/LICENSE-muscles.md`. The app credits it on the figure and in `credits.html`.
- **3D body:** the [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh, shape targets and skeleton weights, released as CC0 (public domain). `tools/build-body.mjs` turns them into `models/body.bin` and `models/skin.bin`.
- **three.js** (MIT), in `vendor/` with its license (`vendor/three.LICENSE`).
- **Fonts:** [Space Grotesk](https://github.com/floriankarsten/space-grotesk) and [Manrope](https://github.com/googlefonts/manrope), both under the SIL Open Font License 1.1, in `fonts/` with their licenses.
