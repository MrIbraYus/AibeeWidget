import { PLATFORMS } from './platforms.js';

export const SCHEMA_VERSION = 1;

export function defaultSettings() {
  return {
    name: '',
    theme: 'system', // 'system' | 'light' | 'dark'
    weekStart: 1, // 0 = Sunday, 1 = Monday
    rolloverHour: 0, // the "day" begins at this local hour (0–6)
    reminders: {
      enabled: true,
      followUpMinutes: 60, // 0 = no follow-ups
      silent: false,
    },
    platforms: Object.fromEntries(
      PLATFORMS.map((p) => [p.id, { enabled: true, reminder: true, time: p.defaultTime }]),
    ),
    badge: true, // show today's pending count on the app icon
    push: { enabled: false, serverUrl: '' },
  };
}

export function defaultState() {
  return { version: SCHEMA_VERSION, settings: defaultSettings(), records: {}, notifyLog: {} };
}
