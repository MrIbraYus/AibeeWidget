// Pure statistics over the records map.
import { PLATFORM_IDS } from './platforms.js';
import { addDays, daysInMonth, monthStartKey, startOfWeek, diffDays } from './dates.js';

const stat = (records, day, pid) => records[day]?.[pid]?.s;

export function dayCounts(records, day, ids = PLATFORM_IDS) {
  let posted = 0;
  let skipped = 0;
  for (const id of ids) {
    const s = stat(records, day, id);
    if (s === 'posted') posted++;
    else if (s === 'skipped') skipped++;
  }
  return { posted, skipped, pending: ids.length - posted - skipped, total: ids.length };
}

export const postedIds = (records, day) =>
  PLATFORM_IDS.filter((id) => stat(records, day, id) === 'posted');

/** Current streak of consecutive days with ≥1 post. Today may still be open. */
export function currentStreak(records, today) {
  let day = postedIds(records, today).length ? today : addDays(today, -1);
  let n = 0;
  while (postedIds(records, day).length) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(records) {
  const days = Object.keys(records).filter((d) => postedIds(records, d).length).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Summary over [from, to] inclusive, clipped to today (future days don't count). */
export function periodSummary(records, from, to, today) {
  const end = to > today ? today : to;
  const out = {
    days: 0,
    activeDays: 0,
    posts: 0,
    skips: 0,
    perfectDays: 0,
    byPlatform: Object.fromEntries(PLATFORM_IDS.map((id) => [id, { posted: 0, skipped: 0 }])),
    consistency: 0,
  };
  if (end < from) return out;
  for (let d = from; d <= end; d = addDays(d, 1)) {
    out.days++;
    const c = dayCounts(records, d);
    if (c.posted) out.activeDays++;
    out.posts += c.posted;
    out.skips += c.skipped;
    if (c.posted && c.pending === 0) out.perfectDays++;
    for (const id of PLATFORM_IDS) {
      const s = stat(records, d, id);
      if (s) out.byPlatform[id][s]++;
    }
  }
  out.consistency = out.days ? Math.round((out.activeDays / out.days) * 100) : 0;
  return out;
}

export function weekRange(today, weekStart = 1) {
  const from = startOfWeek(today, weekStart);
  return { from, to: addDays(from, 6) };
}
export function monthRange(y, m) {
  return { from: monthStartKey(y, m), to: `${y}-${String(m).padStart(2, '0')}-${String(daysInMonth(y, m)).padStart(2, '0')}` };
}
/** The seven days ending today, oldest first. */
export const last7 = (today) => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
