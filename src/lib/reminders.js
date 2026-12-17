// Pure reminder engine: "given now + settings + today's statuses, what is due?"
// Runs in the browser scheduler AND in the optional push server.
import { PLATFORM_IDS } from './platforms.js';
import { dayKeyFor, logicalMinute, logicalOf, addDays } from './dates.js';

export const MAX_FOLLOWUPS = 3;

/**
 * @param nowMs     current instant
 * @param settings  app settings
 * @param records   { [dayKey]: { [platformId]: { s, at } } }
 * @param log       { [dayKey]: { [platformId]: { count, last } } } what was already sent
 * @param tz        IANA timezone (undefined = device)
 * @returns { dayKey, due: [{ pid, kind: 'first' | 'followup' }] }
 */
export function dueReminders({ nowMs, settings, records = {}, log = {}, tz }) {
  const rollover = settings.rolloverHour || 0;
  const dayKey = dayKeyFor(nowMs, rollover, tz);
  const due = [];
  if (!settings.reminders?.enabled) return { dayKey, due };

  const nowMin = logicalMinute(nowMs, rollover, tz);
  const followUp = settings.reminders.followUpMinutes || 0;

  for (const pid of PLATFORM_IDS) {
    const ps = settings.platforms?.[pid];
    if (!ps || !ps.enabled || !ps.reminder) continue;
    if (records[dayKey]?.[pid]?.s) continue; // posted or skipped: never nag
    if (nowMin < logicalOf(ps.time, rollover)) continue; // not time yet today

    const sent = log[dayKey]?.[pid];
    if (!sent) {
      due.push({ pid, kind: 'first' });
    } else if (
      followUp > 0 &&
      sent.count < 1 + MAX_FOLLOWUPS &&
      nowMs - sent.last >= followUp * 60000
    ) {
      due.push({ pid, kind: 'followup' });
    }
  }
  return { dayKey, due };
}

/** Record that reminders were delivered; keeps only the last few days. */
export function markNotified(log, dayKey, pids, nowMs) {
  const next = {};
  for (const k of Object.keys(log)) if (k >= addDays(dayKey, -3)) next[k] = log[k];
  const day = { ...(next[dayKey] || {}) };
  for (const pid of pids) day[pid] = { count: (day[pid]?.count || 0) + 1, last: nowMs };
  next[dayKey] = day;
  return next;
}

/** Platforms enabled for tracking that are still pending on `dayKey` (drives the icon badge). */
export function pendingCount(settings, records, dayKey) {
  return PLATFORM_IDS.filter((pid) => settings.platforms?.[pid]?.enabled && !records?.[dayKey]?.[pid]?.s).length;
}
