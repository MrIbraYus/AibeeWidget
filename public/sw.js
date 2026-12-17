/* Cadence service worker
 * 1. Offline: precaches the app shell (including Vite's hashed assets) so the app opens with no network.
 * 2. Notifications: reminders are displayed through registration.showNotification (required on iOS/Android).
 * 3. Web Push: shows a notification when the push server sends one, even if the app is closed.
 */
const CACHE = 'cadence-v1';
const SCOPE = self.registration.scope;
const url = (p) => new URL(p, SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const core = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png', 'icons/favicon-32.png', 'icons/apple-touch-icon.png'].map(url);
      await cache.addAll(core);
      // Discover the hashed JS/CSS the page needs by reading the built index.html.
      try {
        const html = await (await fetch(url('index.html'), { cache: 'no-cache' })).text();
        const assets = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => url(m[1].replace(/^\.?\//, '')));
        await cache.addAll(assets);
      } catch (_) {}
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.url.includes('/api/')) return;

  if (req.mode === 'navigate') {
    // Network first so updates show up, fall back to the cached shell offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(url('index.html'), copy));
          return res;
        })
        .catch(async () => (await caches.match(url('index.html'), { ignoreVary: true })) || (await caches.match(url('./'), { ignoreVary: true })) || Response.error()),
    );
    return;
  }
  // Static assets: cache first, refresh in the background.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});

/* ---- Web Push ---- */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: 'Time to post', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Time to post';
  // Refresh the icon badge with the server-computed pending count (works while the app is closed).
  const badge =
    typeof data.pending === 'number' && 'setAppBadge' in self.navigator
      ? (data.pending > 0 ? self.navigator.setAppBadge(data.pending) : self.navigator.clearAppBadge()).catch(() => {})
      : Promise.resolve();
  event.waitUntil(
    Promise.all([badge, self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag, // same tag as the in-app reminder, so duplicates replace each other
      renotify: !!data.tag,
      silent: !!data.silent,
      icon: url('icons/icon-192.png'),
      badge: url('icons/badge-96.png'),
      data: { url: data.url || './' },
    })]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', SCOPE).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if (c.url.startsWith(SCOPE) && 'focus' in c) {
          await c.focus();
          if ('navigate' in c) await c.navigate(target).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
