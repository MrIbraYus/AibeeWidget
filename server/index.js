// Cadence push server: sends reminders when the app is fully closed.
// It stores, per device, only: push subscription, timezone, reminder schedule and
// the last two days of posted/skipped statuses. It reuses the app's own reminder
// engine (../src/lib/reminders.js), so server and app always agree on what is due.
//
//   cd server && npm install && npm start
//   env: PORT (8787) · ALLOWED_ORIGIN (* ) · VAPID_SUBJECT (mailto:you@example.com) · DATA_DIR (./data)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';
import { dueReminders, markNotified } from '../src/lib/reminders.js';
import { reminderMessage, notificationTag } from '../src/lib/messages.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(here, 'data');
const PORT = Number(process.env.PORT) || 8787;
const ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const TICK_MS = 30_000;
fs.mkdirSync(DATA_DIR, { recursive: true });

// ---- VAPID keys (generated once, then reused) ----
const keyFile = path.join(DATA_DIR, 'vapid.json');
let vapid;
if (fs.existsSync(keyFile)) vapid = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
else {
  vapid = webpush.generateVAPIDKeys();
  fs.writeFileSync(keyFile, JSON.stringify(vapid), { mode: 0o600 });
}
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', vapid.publicKey, vapid.privateKey);

// ---- tiny JSON store keyed by push endpoint ----
const subsFile = path.join(DATA_DIR, 'subs.json');
let subs = fs.existsSync(subsFile) ? JSON.parse(fs.readFileSync(subsFile, 'utf8')) : {};
const persist = () => fs.writeFileSync(subsFile, JSON.stringify(subs));

// ---- validation of untrusted client input ----
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function validTz(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
function cleanBody(b) {
  const sub = b?.subscription;
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return null;
  if (!validTz(b.tz)) return null;
  const platforms = {};
  for (const id of ['linkedin', 'instagram', 'tiktok']) {
    const p = b.settings?.platforms?.[id];
    if (!p || !TIME.test(p.time)) return null;
    platforms[id] = { enabled: !!p.enabled, reminder: !!p.reminder, time: p.time };
  }
  const records = {};
  for (const [d, v] of Object.entries(b.records || {})) {
    if (!DAY.test(d)) continue;
    records[d] = {};
    for (const [id, r] of Object.entries(v || {})) if (platforms[id] && ['posted', 'skipped'].includes(r?.s)) records[d][id] = { s: r.s };
  }
  const rollover = Number.isInteger(b.settings?.rolloverHour) ? Math.min(6, Math.max(0, b.settings.rolloverHour)) : 0;
  const rem = b.settings?.reminders || {};
  return {
    subscription: { endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } },
    tz: b.tz,
    settings: {
      rolloverHour: rollover,
      reminders: { enabled: rem.enabled !== false, followUpMinutes: [0, 30, 60, 120].includes(rem.followUpMinutes) ? rem.followUpMinutes : 60, silent: !!rem.silent },
      platforms,
    },
    records,
  };
}

// ---- scheduler ----
export async function tick(now = Date.now()) {
  let dirty = false;
  for (const [endpoint, rec] of Object.entries(subs)) {
    const { dayKey, due } = dueReminders({ nowMs: now, settings: rec.settings, records: rec.records, log: rec.log || {}, tz: rec.tz });
    if (!due.length) continue;
    const delivered = [];
    for (const { pid, kind } of due) {
      const { title, body } = reminderMessage(pid, kind, dayKey);
      const payload = JSON.stringify({ title, body, tag: notificationTag(dayKey, pid), url: `./?platform=${pid}`, silent: rec.settings.reminders.silent });
      try {
        await webpush.sendNotification(rec.subscription, payload, { TTL: 3600, urgency: 'normal' });
        delivered.push(pid);
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          delete subs[endpoint]; // subscription expired or the app was uninstalled
          dirty = true;
          break;
        }
        console.warn('push failed', e.statusCode || e.message);
      }
    }
    if (delivered.length && subs[endpoint]) {
      rec.log = markNotified(rec.log || {}, dayKey, delivered, now);
      dirty = true;
    }
  }
  if (dirty) persist();
}

// ---- HTTP ----
function send(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  res.end(JSON.stringify(obj));
}
const readJson = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 50_000) {
        reject(new Error('too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch (e) {
        reject(e);
      }
    });
  });

export const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, {});
  try {
    if (req.method === 'GET' && pathname === '/api/vapid-public-key') return send(res, 200, { key: vapid.publicKey });
    if (req.method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true, devices: Object.keys(subs).length });
    if (req.method === 'POST' && pathname === '/api/sync') {
      const clean = cleanBody(await readJson(req));
      if (!clean) return send(res, 400, { error: 'invalid payload' });
      const prev = subs[clean.subscription.endpoint];
      subs[clean.subscription.endpoint] = { ...clean, log: prev?.log || {}, updated: Date.now() };
      persist();
      return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/unsubscribe') {
      const { endpoint } = await readJson(req);
      delete subs[endpoint];
      persist();
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'not found' });
  } catch {
    send(res, 400, { error: 'bad request' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`Cadence push server on :${PORT} (${Object.keys(subs).length} devices)`));
  setInterval(() => tick().catch((e) => console.error(e)), TICK_MS);
  tick().catch(() => {});
}
