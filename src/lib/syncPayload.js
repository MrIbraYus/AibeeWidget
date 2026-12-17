// Validation of untrusted /api/sync bodies, shared by the Node server and the Cloudflare Worker.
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
export function cleanSyncBody(b) {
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
      badge: b.settings?.badge !== false,
      reminders: { enabled: rem.enabled !== false, followUpMinutes: [0, 30, 60, 120].includes(rem.followUpMinutes) ? rem.followUpMinutes : 60, silent: !!rem.silent },
      platforms,
    },
    records,
  };
}

