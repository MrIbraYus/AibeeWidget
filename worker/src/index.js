// Cadence push — Cloudflare Worker. Free tier is enough for personal use.
//  • HTTP:  /api/vapid-public-key · /api/sync · /api/unsubscribe · /api/health
//  • Cron:  every minute, decide who is due (same engine as the app) and send Web Push.
// State lives in one KV namespace (binding CADENCE). Free-tier friendly: no list() calls,
// only an index key, and writes happen on sync/subscribe/delivery.
import { dueReminders, markNotified, pendingCount } from '../../src/lib/reminders.js';
import { reminderMessage, notificationTag } from '../../src/lib/messages.js';
import { cleanSyncBody } from '../../src/lib/syncPayload.js';
import { generateVapidKeys, sendPush } from './webpush.js';

const DEFAULT_SUBJECT = 'https://github.com/'; // overridable with the VAPID_SUBJECT variable (mailto: or https:)

const sha = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function getVapid(env) {
  let v = await env.CADENCE.get('vapid', 'json');
  if (!v) {
    v = await generateVapidKeys();
    await env.CADENCE.put('vapid', JSON.stringify(v));
  }
  return v;
}
const getIndex = async (env) => (await env.CADENCE.get('index', 'json')) || [];

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  };
}
const json = (env, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(env) } });

async function handleFetch(request, env) {
  const { pathname } = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });

  if (request.method === 'GET' && pathname === '/api/vapid-public-key') return json(env, { key: (await getVapid(env)).publicKey });
  if (request.method === 'GET' && (pathname === '/api/health' || pathname === '/')) {
    return json(env, { ok: true, devices: (await getIndex(env)).length });
  }

  if (request.method === 'POST' && pathname === '/api/sync') {
    let body;
    try {
      if (Number(request.headers.get('content-length') || 0) > 50_000) throw new Error('too large');
      body = await request.json();
    } catch {
      return json(env, { error: 'bad request' }, 400);
    }
    const clean = cleanSyncBody(body);
    if (!clean) return json(env, { error: 'invalid payload' }, 400);
    const id = await sha(clean.subscription.endpoint);
    const prev = await env.CADENCE.get(`sub:${id}`, 'json');
    await env.CADENCE.put(`sub:${id}`, JSON.stringify({ ...clean, log: prev?.log || {}, updated: Date.now() }));
    const index = await getIndex(env);
    if (!index.includes(id)) await env.CADENCE.put('index', JSON.stringify([...index, id]));
    return json(env, { ok: true });
  }

  if (request.method === 'POST' && pathname === '/api/unsubscribe') {
    const { endpoint } = await request.json().catch(() => ({}));
    if (typeof endpoint === 'string') await removeSub(env, await sha(endpoint));
    return json(env, { ok: true });
  }
  if (request.method === 'POST' && pathname === '/api/test') {
    // Sends a test push to one stored device and reports the push service's verdict (diagnostics).
    const { endpoint } = await request.json().catch(() => ({}));
    const rec = typeof endpoint === 'string' ? await env.CADENCE.get(`sub:${await sha(endpoint)}`, 'json') : null;
    if (!rec) return json(env, { ok: false, error: 'This device is not registered. Turn background push off and on again.' }, 404);
    try {
      const res = await sendPush(
        rec.subscription,
        JSON.stringify({ title: 'Background push works ✓', body: 'This arrived through the server, even if the app is closed.', tag: 'cadence-test-push', url: './' }),
        await getVapid(env),
        { subject: env.VAPID_SUBJECT || DEFAULT_SUBJECT },
      );
      return json(env, { ok: res.ok, status: res.status, detail: res.ok ? '' : (await res.text().catch(() => '')).slice(0, 200) });
    } catch (e) {
      return json(env, { ok: false, error: e.message }, 502);
    }
  }
  return json(env, { error: 'not found' }, 404);
}

async function removeSub(env, id) {
  await env.CADENCE.delete(`sub:${id}`);
  const index = await getIndex(env);
  if (index.includes(id)) await env.CADENCE.put('index', JSON.stringify(index.filter((x) => x !== id)));
}

/** One scheduler pass. Exported for tests. */
export async function tick(env, now = Date.now(), fetchImpl = fetch) {
  const index = await getIndex(env);
  if (!index.length) return { sent: 0 };
  const vapid = await getVapid(env);
  const subject = env.VAPID_SUBJECT || DEFAULT_SUBJECT;
  let sent = 0;

  for (const id of index) {
    const rec = await env.CADENCE.get(`sub:${id}`, 'json');
    if (!rec) continue;
    const { dayKey, due } = dueReminders({ nowMs: now, settings: rec.settings, records: rec.records, log: rec.log || {}, tz: rec.tz });
    if (!due.length) continue;

    const delivered = [];
    let gone = false;
    for (const { pid, kind } of due) {
      const { title, body } = reminderMessage(pid, kind, dayKey);
      const payload = JSON.stringify({ title, body, tag: notificationTag(dayKey, pid), url: `./?platform=${pid}`, silent: rec.settings.reminders.silent, pending: rec.settings.badge ? pendingCount(rec.settings, rec.records, dayKey) : undefined });
      try {
        const res = await sendPush(rec.subscription, payload, vapid, { subject, fetchImpl });
        if (res.status === 404 || res.status === 410) {
          gone = true; // app uninstalled or permission revoked
          break;
        }
        if (res.ok) delivered.push(pid);
        else console.warn('push rejected', res.status, await res.text().catch(() => ''));
      } catch (e) {
        console.warn('push failed', e.message);
      }
    }
    if (gone) await removeSub(env, id);
    else if (delivered.length) {
      rec.log = markNotified(rec.log || {}, dayKey, delivered, now);
      await env.CADENCE.put(`sub:${id}`, JSON.stringify(rec));
      sent += delivered.length;
    }
  }
  return { sent };
}

export default {
  fetch: handleFetch,
  scheduled: (_event, env, ctx) => ctx.waitUntil(tick(env)),
};
