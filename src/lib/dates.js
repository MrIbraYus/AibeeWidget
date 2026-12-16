// Date helpers. A "day key" is a local calendar date string, YYYY-MM-DD.
// All logic is timezone-aware (tz = IANA name, or undefined for the device zone)
// so the very same code runs in the browser and on the push server.

const pad = (n) => String(n).padStart(2, '0');
const fmtCache = new Map();

function formatter(tz) {
  const k = tz || '';
  if (!fmtCache.has(k)) {
    fmtCache.set(
      k,
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz || undefined,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    );
  }
  return fmtCache.get(k);
}

/** Wall-clock parts of an instant in a timezone. */
export function wallParts(ms, tz) {
  const o = {};
  for (const p of formatter(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, min: +o.minute };
}

/** Day key for an instant. `rolloverHour` shifts the start of the day (night owls). */
export function dayKeyFor(ms, rolloverHour = 0, tz) {
  const p = wallParts(ms - rolloverHour * 3600000, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

export const timeToMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** Minutes since the (rollover-adjusted) start of the day. */
export function logicalMinute(ms, rolloverHour = 0, tz) {
  const p = wallParts(ms, tz);
  return (p.h * 60 + p.min - rolloverHour * 60 + 1440) % 1440;
}
export const logicalOf = (hhmm, rolloverHour = 0) =>
  (timeToMinutes(hhmm) - rolloverHour * 60 + 1440) % 1440;

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}
/** Local Date at noon for a key (noon avoids DST edge cases when formatting). */
export const keyToDate = (key) => {
  const { y, m, d } = parseKey(key);
  return new Date(y, m - 1, d, 12);
};
export function addDays(key, n) {
  const { y, m, d } = parseKey(key);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const weekdayOf = (key) => {
  const { y, m, d } = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
};
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const monthStartKey = (y, m) => `${y}-${pad(m)}-01`;
export const diffDays = (a, b) => {
  const pa = parseKey(a);
  const pb = parseKey(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
};
export function startOfWeek(key, weekStart = 1) {
  return addDays(key, -((weekdayOf(key) - weekStart + 7) % 7));
}

// ---- display formatting (locale aware) ----
export const fmtLong = (key) =>
  keyToDate(key).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
export const fmtShort = (key) =>
  keyToDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const fmtWeekdayShort = (key) =>
  keyToDate(key).toLocaleDateString(undefined, { weekday: 'short' });
export const fmtMonthYear = (y, m) =>
  new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
export const fmtTime12 = (hhmm) => {
  const mins = timeToMinutes(hhmm);
  return new Date(2000, 0, 1, Math.floor(mins / 60), mins % 60).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
};
export const fmtClock = (ms) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
