import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptPayload, generateVapidKeys, sendPush, b64u } from '../worker/src/webpush.js';

// Receiver side of RFC 8291, written independently with node:crypto, to prove our sender is decodable.
function decrypt(body, uaPrivateKey, uaPublic, authSecret) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const cipher = body.subarray(21 + idlen);
  const ecdh = crypto.ECDH.convertKey; // (unused, keeps lint quiet)
  void ecdh;
  const shared = uaPrivateKey.computeSecret(asPublic);
  const hk = (s, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hk(authSecret, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cipher.subarray(cipher.length - 16));
  const plain = Buffer.concat([d.update(cipher.subarray(0, cipher.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2, 'last-record delimiter');
  return plain.subarray(0, plain.length - 1).toString();
}

function fakeSubscription() {
  const ua = crypto.createECDH('prime256v1');
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ua, auth, sub: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u.encode(ua.getPublicKey()), auth: b64u.encode(auth) } } };
}

test('aes128gcm payload round-trips (incl. unicode)', async () => {
  const { ua, auth, sub } = fakeSubscription();
  const msg = JSON.stringify({ title: 'Time to post on LinkedIn ✓', body: 'Ünïcode 🚀' });
  const body = await encryptPayload(sub, msg);
  assert.equal(decrypt(Buffer.from(body), ua, ua.getPublicKey(), auth), msg);
});

test('sendPush sends RFC 8291/8292 headers and a verifiable VAPID signature', async () => {
  const { sub } = fakeSubscription();
  const vapid = await generateVapidKeys();
  let seen;
  const res = await sendPush(sub, 'hi', vapid, { subject: 'https://example.com', fetchImpl: async (url, init) => ((seen = { url, init }), new Response(null, { status: 201 })) });
  assert.equal(res.status, 201);
  assert.equal(seen.url, sub.endpoint);
  assert.equal(seen.init.headers['Content-Encoding'], 'aes128gcm');
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(seen.init.headers.Authorization);
  assert.ok(m);
  const [h, c, s] = m[1].split('.');
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://web.push.apple.com');
  assert.equal(m[2], vapid.publicKey);
  const pub = await crypto.subtle.importKey('raw', b64u.decode(vapid.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64u.decode(s), new TextEncoder().encode(`${h}.${c}`)));
});
