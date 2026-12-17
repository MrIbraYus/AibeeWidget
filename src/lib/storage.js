import { defaultState, defaultSettings, SCHEMA_VERSION } from './defaults.js';
import { PLATFORM_IDS } from './platforms.js';

export const STORAGE_KEY = 'cadence.v1';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Merge untrusted settings over defaults, keeping only valid values. */
export function sanitizeSettings(raw) {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  const s = { ...d };
  if (typeof raw.name === 'string') s.name = raw.name.slice(0, 40);
  if (['system', 'light', 'dark'].includes(raw.theme)) s.theme = raw.theme;
  if ([0, 1].includes(raw.weekStart)) s.weekStart = raw.weekStart;
  if (Number.isInteger(raw.rolloverHour) && raw.rolloverHour >= 0 && raw.rolloverHour <= 6)
    s.rolloverHour = raw.rolloverHour;
  if (isObj(raw.reminders)) {
    s.reminders = {
      enabled: raw.reminders.enabled !== false,
      followUpMinutes: [0, 30, 60, 120].includes(raw.reminders.followUpMinutes)
        ? raw.reminders.followUpMinutes
        : d.reminders.followUpMinutes,
      silent: !!raw.reminders.silent,
    };
  }
  s.platforms = {};
  for (const id of PLATFORM_IDS) {
    const p = raw.platforms?.[id];
    const dp = d.platforms[id];
    s.platforms[id] = {
      enabled: p?.enabled !== false,
      reminder: p?.reminder !== false,
      time: typeof p?.time === 'string' && TIME_RE.test(p.time) ? p.time : dp.time,
    };
  }
  s.badge = raw.badge !== false;
  if (isObj(raw.push)) {
    s.push = {
      enabled: !!raw.push.enabled,
      serverUrl: typeof raw.push.serverUrl === 'string' ? raw.push.serverUrl.trim().slice(0, 200) : '',
    };
  }
  return s;
}

export function sanitizeRecords(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [day, val] of Object.entries(raw)) {
    if (!DAY_RE.test(day) || !isObj(val)) continue;
    const entry = {};
    for (const id of PLATFORM_IDS) {
      const r = val[id];
      if (isObj(r) && (r.s === 'posted' || r.s === 'skipped'))
        entry[id] = { s: r.s, at: Number.isFinite(r.at) ? r.at : 0 };
    }
    if (Object.keys(entry).length) out[day] = entry;
  }
  return out;
}

export function sanitizeState(raw) {
  if (!isObj(raw)) return defaultState();
  return {
    version: SCHEMA_VERSION,
    settings: sanitizeSettings(raw.settings),
    records: sanitizeRecords(raw.records),
    notifyLog: isObj(raw.notifyLog) ? raw.notifyLog : {},
  };
}

export function loadState() {
  try {
    const txt = localStorage.getItem(STORAGE_KEY);
    return txt ? sanitizeState(JSON.parse(txt)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // storage full / blocked: the app keeps working in memory
  }
}
