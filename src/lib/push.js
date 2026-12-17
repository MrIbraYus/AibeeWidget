// Optional Web Push client. Needs the small server in /server (see docs).
import { PLATFORM_IDS } from './platforms.js';
import { addDays, dayKeyFor } from './dates.js';

const b64ToU8 = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Accepts "my-worker.me.workers.dev", "https://…/", or a pasted /api URL. */
export function normalizeServerUrl(input) {
  let u = String(input || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u.replace(/\/api(\/.*)?$/, '').replace(/\/+$/, '');
}
const clean = (url) => normalizeServerUrl(url);

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Everything the server needs to decide whether to nudge: schedule + recent statuses. */
export function buildSyncPayload(state, nowMs = Date.now()) {
  const { settings, records } = state;
  const today = dayKeyFor(nowMs, settings.rolloverHour);
  const recent = {};
  for (const d of [addDays(today, -1), today]) if (records[d]) recent[d] = records[d];
  return {
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    settings: {
      rolloverHour: settings.rolloverHour,
      reminders: settings.reminders,
      badge: settings.badge,
      platforms: Object.fromEntries(
        PLATFORM_IDS.map((id) => [id, settings.platforms[id]]),
      ),
    },
    records: recent,
  };
}

async function post(serverUrl, path, body, method = 'POST') {
  const res = await fetch(`${clean(serverUrl)}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Server responded ${res.status}`);
}

export async function enablePush(serverUrl, state) {
  if (!pushSupported()) throw new Error('Push is not supported here.');
  const reg = await navigator.serviceWorker.ready;
  const keyRes = await fetch(`${clean(serverUrl)}/api/vapid-public-key`);
  if (!keyRes.ok) throw new Error('Could not reach the push server.');
  const { key } = await keyRes.json();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
  }
  await post(serverUrl, '/api/sync', { subscription: sub.toJSON(), ...buildSyncPayload(state) });
}

export async function syncPush(serverUrl, state) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return false;
  await post(serverUrl, '/api/sync', { subscription: sub.toJSON(), ...buildSyncPayload(state) });
  return true;
}

export async function disablePush(serverUrl) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return;
  try {
    if (serverUrl) await post(serverUrl, '/api/unsubscribe', { endpoint: sub.endpoint });
  } finally {
    await sub.unsubscribe();
  }
}

/** Ask the server to push a test message to this device and report the push service's answer. */
export async function sendTestPush(serverUrl) {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) throw new Error('This device is not subscribed. Turn background push off and on again.');
  const res = await fetch(`${clean(serverUrl)}/api/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) throw new Error(out.error || `Push service answered ${out.status || res.status}. ${out.detail || ''}`.trim());
}
