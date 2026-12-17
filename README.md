# Cadence — Social posting reminders (PWA)

A calm daily dashboard that reminds you to post on **LinkedIn, Instagram and TikTok**. Mark each as posted or skip it, see your history, and get reminders at times you choose. Installable on iPhone and Android, works offline, all data stays on your device.

```bash
npm install
npm run dev        # develop (service worker is disabled in dev)
npm run build      # production build → dist/
npm run preview    # serve the build; test PWA + offline here
npm test           # unit tests for dates, reminders, stats, reducer
```
Host `dist/` on any **HTTPS** static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages). It uses relative paths, so sub-folders work. PWAs, service workers and push require HTTPS (localhost is exempt).

## Install on iPhone
1. Open the site in **Safari** (iOS 16.4+ for notifications).
2. Share → **Add to Home Screen** → Add.
3. Open Cadence from the Home Screen icon → Settings → Notifications → **Enable**.

## Architecture
| Layer | Files |
|---|---|
| Pure logic (shared by app **and** server, unit-tested) | `src/lib/dates.js` `reminders.js` `stats.js` `messages.js` |
| State | `src/state/` — reducer + `localStorage` (one JSON doc, validated on load, synced across tabs) |
| UI | `src/components/`, `src/views/` (Today · History · Settings) |
| PWA | `public/sw.js`, `public/manifest.webmanifest`, `public/icons/` |
| Optional push | `src/lib/push.js`, `worker/` (Cloudflare), `server/` (Node) |

**Data model.** `records[YYYY-MM-DD][platform] = { s: 'posted'|'skipped', at }`. *Pending* is the absence of a key, so a (day, platform) pair can never be duplicated, and a new day is automatically "all pending" while history is kept. The day key is derived from local time (optionally shifted by a "day starts at" hour for night owls) and re-evaluated every 15 s and on focus, so the dashboard rolls over at midnight even if the phone slept through it.

## How reminders work (three layers)
1. **In-app scheduler** (`useReminderScheduler`) checks every 20 s and on focus/visibility using the pure `dueReminders()` function: time reached + still pending + not yet sent (+ up to 3 follow-ups at your interval). Posted/skipped platforms are never reminded and their delivered notifications are dismissed. App visible → in-app banner; app in background → system notification via the service worker (`registration.showNotification`, the only method that works on iOS/Android).
2. **Missed-reminder catch-up.** Each reminder is logged once delivered; if the phone froze the app at 09:00, the reminder fires the next time it wakes.
3. **Web Push (optional, `server/`).** The only way to be notified when the app is *completely closed*. The app syncs just your schedule + today's statuses to a tiny server, which runs the same `dueReminders()` and sends Web Push. Notification tags are per day+platform, so push and in-app reminders replace rather than duplicate each other.

### Browser / OS limits (be aware)
- **iOS:** notifications and Web Push work **only for a PWA added to the Home Screen** (iOS/iPadOS 16.4+), never in a normal Safari tab. Permission must be requested from a tap (the Enable button). iOS has no notification action buttons, and suspends idle web apps, so without push, timers do not run when the app is closed.
- **Is a backend needed?** For *guaranteed* delivery with the app closed: **yes**. Browsers have no reliable local scheduled-notification API (Chrome's Notification Triggers was abandoned; iOS never had it). Without a server you still get reminders whenever the app is open or recently active, plus catch-up on next open.
- **Android/Chrome & desktop:** same code works; installed PWAs are woken by push reliably.
- Denied permission can only be undone in system/browser settings.

### Background push: deploy the free Cloudflare Worker (no computer needed)
`worker/` is the recommended server: free, always on, runs a cron every minute, and uses the same reminder engine as the app. It sends standards-based `aes128gcm` + VAPID pushes, which Apple requires.

1. Create a free account at cloudflare.com, then open **Workers & Pages** once and choose your `workers.dev` subdomain.
2. Create an API token: My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers**. Copy it. Also copy your **Account ID** (shown on the Workers & Pages page).
3. In GitHub: repo → Settings → Secrets and variables → Actions → New repository secret. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Repo → **Actions** → *Deploy push server (Cloudflare Worker)* → **Run workflow**. When it finishes, the run summary shows your address (`https://cadence-push.<you>.workers.dev`).
5. In Cadence (installed on the Home Screen) → Settings → **Background push** → paste the address → **Turn on** → **Test**.

If your app is not hosted at `mribrayus.github.io`, edit `ALLOWED_ORIGIN` in `worker/wrangler.toml`.
Run locally: `cd worker && npm install && npm run dev`.

### Alternative: self-hosted Node server
`server/` does the same job on any machine with HTTPS: `cd server && npm install && npm start`.
Env: `PORT`, `ALLOWED_ORIGIN`, `VAPID_SUBJECT`, `DATA_DIR`.

Per device the server stores only: push subscription, timezone, reminder times, and the last two days' statuses.

## Icon badge
The Cadence icon shows how many platforms are still pending today (Badging API; installed PWA, iOS 16.4+ with notifications allowed). It updates on every status change and when the app opens, and each reminder push from the server carries the current count, so it also refreshes while the app is closed. Toggle: Settings → Notifications → Icon badge.

## Settings summary
Per-platform enable/reminder/time · "same time for all" · master switch · follow-up interval · silent mode · test notification · light/dark/auto · week start · day-start hour · backup export/import · erase.
