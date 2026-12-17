import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import worker, { tick } from '../worker/src/index.js';
import { b64u } from '../worker/src/webpush.js';

const kvStore = () => {
  const m = new Map();
  return { get: async (k, t) => (m.has(k) ? (t === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), _m: m };
};
const ua = crypto.createECDH('prime256v1');
ua.generateKeys();
const subscription = { endpoint: 'https://web.push.apple.com/device1', keys: { p256dh: b64u.encode(ua.getPublicKey()), auth: b64u.encode(crypto.randomBytes(16)) } };
const body = (records = {}, over = {}) => ({
  subscription,
  tz: 'Europe/London',
  settings: {
    rolloverHour: 0,
    reminders: { enabled: true, followUpMinutes: 60, silent: false },
    platforms: { linkedin: { enabled: true, reminder: true, time: '09:00' }, instagram: { enabled: true, reminder: true, time: '12:30' }, tiktok: { enabled: true, reminder: true, time: '18:00' } },
  },
  records,
  ...over,
});
const call = (env, path, method = 'GET', b) => worker.fetch(new Request('https://w.example' + path, { method, body: b ? JSON.stringify(b) : undefined, headers: { 'content-type': 'application/json' } }), env);

test('worker: vapid key is stable, sync validates and stores one device', async () => {
  const env = { CADENCE: kvStore() };
  const k1 = (await (await call(env, '/api/vapid-public-key')).json()).key;
  const k2 = (await (await call(env, '/api/vapid-public-key')).json()).key;
  assert.equal(k1, k2);
  assert.equal(b64u.decode(k1).length, 65);
  assert.equal((await call(env, '/api/sync', 'POST', { subscription: { endpoint: 'http://x' } })).status, 400);
  assert.equal((await call(env, '/api/sync', 'POST', body())).status, 200);
  assert.equal((await call(env, '/api/sync', 'POST', body())).status, 200); // idempotent
  assert.equal((await (await call(env, '/api/health')).json()).devices, 1);
});

test('worker tick: sends due reminders once, skips posted, follows up, cleans up gone devices', async () => {
  const env = { CADENCE: kvStore() };
  await call(env, '/api/sync', 'POST', body({ '2026-03-10': { linkedin: { s: 'posted' } } }));
  const sent = [];
  const ok = async (url, init) => (sent.push({ url, init }), new Response(null, { status: 201 }));
  const at = (iso) => Date.parse(iso);

  assert.equal((await tick(env, at('2026-03-10T08:00:00Z'), ok)).sent, 0); // too early
  assert.equal((await tick(env, at('2026-03-10T13:00:00Z'), ok)).sent, 1); // instagram (linkedin posted)
  assert.equal(sent[0].url, subscription.endpoint);
  assert.equal(sent[0].init.headers['Content-Encoding'], 'aes128gcm');
  assert.equal((await tick(env, at('2026-03-10T13:10:00Z'), ok)).sent, 0); // no duplicate
  assert.equal((await tick(env, at('2026-03-10T14:31:00Z'), ok)).sent, 1); // follow-up after 60 min
  assert.equal(sent.length, 2);

  const gone = async () => new Response(null, { status: 410 });
  assert.equal((await tick(env, at('2026-03-10T19:00:00Z'), gone)).sent, 0);
  assert.equal((await (await call(env, '/api/health')).json()).devices, 0); // expired subscription removed
});

test('worker: unsubscribe removes the device', async () => {
  const env = { CADENCE: kvStore() };
  await call(env, '/api/sync', 'POST', body());
  await call(env, '/api/unsubscribe', 'POST', { endpoint: subscription.endpoint });
  assert.equal((await (await call(env, '/api/health')).json()).devices, 0);
});

test('worker: /api/test reports the push service verdict and rejects unknown devices', async () => {
  const env = { CADENCE: kvStore() };
  assert.equal((await call(env, '/api/test', 'POST', { endpoint: subscription.endpoint })).status, 404);
  await call(env, '/api/sync', 'POST', body());
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('BadJwtToken', { status: 403 });
  try {
    const out = await (await call(env, '/api/test', 'POST', { endpoint: subscription.endpoint })).json();
    assert.equal(out.ok, false);
    assert.equal(out.status, 403);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('worker: push payload carries the pending count for the icon badge', async () => {
  const env = { CADENCE: kvStore() };
  const base = body({ '2026-03-10': { linkedin: { s: 'posted' } } });
  await call(env, '/api/sync', 'POST', { ...base, settings: { ...base.settings, badge: true } });
  let sent;
  await tick(env, Date.parse('2026-03-10T13:00:00Z'), async (_u, init) => ((sent = Buffer.from(init.body)), new Response(null, { status: 201 })));

  // decrypt as the device would (RFC 8291)
  const auth = Buffer.from(subscription.keys.auth, 'base64url');
  const salt = sent.subarray(0, 16);
  const idlen = sent[20];
  const asPub = sent.subarray(21, 21 + idlen);
  const cipher = sent.subarray(21 + idlen);
  const hk = (s, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hk(auth, ua.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
  d.setAuthTag(cipher.subarray(-16));
  const plain = Buffer.concat([d.update(cipher.subarray(0, -16)), d.final()]);
  const msg = JSON.parse(plain.subarray(0, -1).toString());
  assert.equal(msg.pending, 2); // instagram + tiktok still pending, linkedin posted
  assert.match(msg.title, /Instagram/);
});
