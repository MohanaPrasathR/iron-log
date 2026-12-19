# Google Play listing for LastSet

Copy these into Play Console. Graphics are in this folder.

| Field | Value |
|---|---|
| App name | LastSet |
| Category | Health & Fitness |
| Contains ads | No |
| App icon | `play-icon-512.png` (512 × 512) |
| Feature graphic | `feature-graphic-1024x500.png` (1024 × 500) |
| Phone screenshots | `screenshot-1-today.png` to `screenshot-5-plan.png` (1080 × 1920, upload in this order) |
| Privacy policy URL | https://lastset-rho.vercel.app/privacy |
| Account deletion URL | https://lastset-rho.vercel.app/privacy#delete |
| Website | https://lastset-rho.vercel.app |

The app opens `lastset-rho.vercel.app` (set in `android/app/build.gradle` and `res/xml/shortcuts.xml`), because some internet providers in India block `*.pages.dev`; it opened the Netlify copy until version 2.1, but Netlify's free plan runs out of deploys within a month. With your own domain later, change it there and in these links, raise `versionCode`, and build again.

## Short description (80 characters max)

Know what to train and lift today. A gym log that remembers every set.

## Full description

LastSet answers the two questions you walk into the gym with: what should I train today, and what did I lift last time?

Open it and your body shows which muscles are fresh and which still need rest. Today's workout is picked from your own history. Tap Start and every exercise appears with the weights and reps from last time, and a target to beat.

WHAT YOU GET
• Recovery map: your body, muscle by muscle, coloured by how fresh it is
• Up next: learns your split (including A/B weeks) and suggests today's workout
• A fast set table with last time beside every set, already filled in
• Today's target: a weight and rep goal for every exercise, from your own progress
• Rest timer with a goal, and the screen stays on while you train
• Focus mode: one set at a time, with big numbers and big buttons
• Straps and wrist wraps noted per set
• Next-day soreness check-in so you know which sessions worked
• Charts and personal records for every exercise
• A weekly plan built from your days, time and experience
• Import your old workout notes, even messy ones
• Works offline in the gym

YOUR DATA STAYS YOURS
Sign in with your mobile number or Google and your workouts are backed up to your account, private to you. No ads, no tracking, no selling data. Download a backup any time, or delete your account and everything in it from inside the app.

LastSet is free.

## Data safety answers

- Does your app collect or share user data? **Yes, collects. Does not share.**
- Data types collected (Supabase, Vercel, Netlify, Cloudflare and the SMS service only process data for you, so that is not "sharing"):
  - Personal info → **Phone number** (if they sign in with it) and **Email address** (if they sign in with Google): collected, not shared, optional. Purpose: Account management.
  - Personal info → **Name** (from Google, and the optional name in the profile): optional. Purposes: Account management, App functionality.
  - Personal info → **User IDs** (the account ID that keeps each person's backup apart): required. Purpose: Account management.
  - Personal info → **Other info** (age): optional. Purpose: App functionality.
  - Health and fitness → **Fitness info** (workouts, soreness, training days): collected, not shared, required. Purpose: App functionality.
  - Health and fitness → **Health info** (body weight, height, body type): optional (the questions can be skipped). Purpose: App functionality.
  - Messages / user content → **Other user-generated content** (notes on workouts): optional. Purpose: App functionality.
- Is data encrypted in transit? **Yes**
- Can users request that data be deleted? **Yes** (in the app, and at the deletion URL above). Can they delete some data without deleting the account? **Yes** (delete a day in the Log).
- Account creation: **Yes**, with Google sign-in or a mobile number and a one-time code.
- Independent security review: **No**

## The app file

- Build: `node tools/build-android.mjs` (needs Android Studio once, for its Java and SDK). It makes `LastSet.aab` (upload this) and `LastSet.apk` (install it on your own phone to try).
- Package name `io.github.mohanaprasathr.lastset`, version 2.0 (code 2), Android 7 and newer, targets Android 16 (API 36) as Play requires for new apps.
- It is signed with the key in `Downloads/LastSet - Google Play package` (keep that folder safe: every update must be signed with it). The website already trusts this key (`.well-known/assetlinks.json`), so the app opens full screen without an address bar.
- After the first upload, Play signs the app with its own keys: copy **every** SHA-256 listed under "App signing key" in Play Console → Test and release → App integrity → App signing, add them to `.well-known/assetlinks.json` next to the one there, and put the site live **before inviting testers**. Until then copies from Play show an address bar, and links to the site do not open the app.

## Before the first release

1. A Google Play developer account (one payment of US$25). New personal accounts must run a closed test with at least 12 testers for 14 days in a row before they can publish.
2. Create the app in Play Console, fill in the listing below and the forms further down, upload `LastSet.aab` to the closed test track.
3. Give reviewers a way in (App access), or the app may be rejected: Supabase → Authentication → Sign In / Providers → Phone: switch it on (it needs SMS service details even for test numbers), add the test number `12025550123` with a 6-digit code, and set "Test OTPs valid until" a year or more ahead. Sign in once with it and log a few workouts. In Play Console → App content → App access: "All or some functionality is restricted", username `+1 2025550123`, password = the code, and: "Pick +1 in the country list, type 2025550123, tap Send code (no SMS is sent), enter the code."
4. Put the current version live first (phone sign-in and the new privacy policy): reviewers use the live website, not this copy.
5. Publish the Google sign-in screen (Google Cloud → OAuth consent screen → Publish app) so testers can sign in with Google; basic sign-in needs no Google review.

## Other forms

- Content rating questionnaire: Utility/productivity style app, no violence, no user-to-user chat, no gambling → expect "Everyone" / "3+".
- Target audience: **18 and over** is the simplest choice (the privacy policy says not for under 13s).
- Health apps form: choose the fitness category (activity and fitness). It is a fitness log, not a medical app, and uses no body sensors or Health Connect.
- Government / financial features, news: none.
- Advertising ID: **No** (the app has no ads and no tracking).
- Trader status (asked when you create the developer account): a free hobby app is usually "not a trader".
- Contact email: shown publicly on the listing, so a separate support address is better than your personal one.
- App access: reviewers need to sign in. Give them a Supabase test phone number and its fixed code (Authentication → Sign In / Providers → Phone → Test phone numbers).
