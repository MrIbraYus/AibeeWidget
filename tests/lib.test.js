import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKeyFor, logicalMinute, logicalOf, addDays, weekdayOf, startOfWeek, diffDays, daysInMonth } from '../src/lib/dates.js';
import { dueReminders, markNotified } from '../src/lib/reminders.js';
import { defaultSettings } from '../src/lib/defaults.js';
import { currentStreak, longestStreak, periodSummary, dayCounts } from '../src/lib/stats.js';
import { reducer } from '../src/state/reducer.js';
import { sanitizeState } from '../src/lib/storage.js';
import { defaultState } from '../src/lib/defaults.js';

const UTC = 'UTC';
const at = (iso) => Date.parse(iso);

test('dayKeyFor respects timezone and rollover hour', () => {
  assert.equal(dayKeyFor(at('2026-03-10T23:30:00Z'), 0, 'UTC'), '2026-03-10');
  assert.equal(dayKeyFor(at('2026-03-10T23:30:00Z'), 0, 'Asia/Tokyo'), '2026-03-11');
  // 01:30 with a 3 AM rollover still belongs to the previous day
  assert.equal(dayKeyFor(at('2026-03-11T01:30:00Z'), 3, 'UTC'), '2026-03-10');
  assert.equal(dayKeyFor(at('2026-03-11T03:00:00Z'), 3, 'UTC'), '2026-03-11');
});

test('date arithmetic handles month/year/leap boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(diffDays('2026-12-30', '2027-01-02'), 3);
  assert.equal(weekdayOf('2026-12-16'), 3); // Wednesday
  assert.equal(startOfWeek('2026-12-16', 1), '2026-12-14');
  assert.equal(startOfWeek('2026-12-16', 0), '2026-12-13');
});

test('logical minute wraps around the rollover', () => {
  assert.equal(logicalOf('03:00', 3), 0);
  assert.equal(logicalOf('01:00', 3), 22 * 60);
  assert.equal(logicalMinute(at('2026-03-10T04:00:00Z'), 3, 'UTC'), 60);
});

const settings = (over = {}) => {
  const s = defaultSettings();
  s.platforms.linkedin.time = '09:00';
  s.platforms.instagram.time = '12:30';
  s.platforms.tiktok.time = '18:00';
  return { ...s, ...over };
};
const due = (iso, records = {}, log = {}, s = settings()) =>
  dueReminders({ nowMs: at(iso), settings: s, records, log, tz: UTC });

test('nothing is due before its reminder time', () => {
  assert.deepEqual(due('2026-03-10T08:59:00Z').due, []);
});
test('each platform fires at its own time', () => {
  assert.deepEqual(due('2026-03-10T09:00:00Z').due.map((d) => d.pid), ['linkedin']);
  assert.deepEqual(due('2026-03-10T13:00:00Z').due.map((d) => d.pid), ['linkedin', 'instagram']);
  assert.equal(due('2026-03-10T19:00:00Z').due.length, 3);
});
test('posted or skipped platforms are never reminded', () => {
  const records = { '2026-03-10': { linkedin: { s: 'posted', at: 1 }, instagram: { s: 'skipped', at: 1 } } };
  assert.deepEqual(due('2026-03-10T19:00:00Z', records).due.map((d) => d.pid), ['tiktok']);
});
test('reminders are sent once, then follow-ups at the interval, capped at 3', () => {
  const t0 = at('2026-03-10T09:00:00Z');
  let log = markNotified({}, '2026-03-10', ['linkedin'], t0);
  assert.deepEqual(due('2026-03-10T09:30:00Z', {}, log).due, []); // too soon
  assert.deepEqual(due('2026-03-10T10:00:00Z', {}, log).due, [{ pid: 'linkedin', kind: 'followup' }]);
  for (let i = 1; i <= 3; i++) log = markNotified(log, '2026-03-10', ['linkedin'], t0 + i * 3600000);
  assert.equal(log['2026-03-10'].linkedin.count, 4);
  assert.deepEqual(due('2026-03-10T20:00:00Z', {}, log).due.filter((d) => d.pid === 'linkedin'), []);
});
test('follow-ups can be switched off', () => {
  const s = settings();
  s.reminders = { ...s.reminders, followUpMinutes: 0 };
  const log = markNotified({}, '2026-03-10', ['linkedin'], at('2026-03-10T09:00:00Z'));
  assert.deepEqual(due('2026-03-10T15:00:00Z', {}, log, s).due.filter((d) => d.pid === 'linkedin'), []);
});
test('master switch, per-platform reminder and platform enable all suppress reminders', () => {
  let s = settings();
  s.reminders = { ...s.reminders, enabled: false };
  assert.equal(due('2026-03-10T20:00:00Z', {}, {}, s).due.length, 0);
  s = settings();
  s.platforms.tiktok.reminder = false;
  s.platforms.instagram.enabled = false;
  assert.deepEqual(due('2026-03-10T20:00:00Z', {}, {}, s).due.map((d) => d.pid), ['linkedin']);
});
test('a new day starts fresh: yesterday\'s log and statuses do not carry over', () => {
  const records = { '2026-03-10': { linkedin: { s: 'posted', at: 1 } } };
  const log = markNotified({}, '2026-03-10', ['linkedin'], at('2026-03-10T09:00:00Z'));
  assert.deepEqual(due('2026-03-11T09:00:00Z', records, log).due.map((d) => d.pid), ['linkedin']);
});
test('rollover: a 01:00 reminder with a 3 AM day start fires at the end of the logical day', () => {
  const s = settings({ rolloverHour: 3 });
  s.platforms.linkedin.time = '01:00';
  assert.equal(due('2026-03-10T05:00:00Z', {}, {}, s).due.some((d) => d.pid === 'linkedin'), false);
  const r = due('2026-03-11T01:00:00Z', {}, {}, s);
  assert.equal(r.dayKey, '2026-03-10');
  assert.equal(r.due.some((d) => d.pid === 'linkedin'), true);
});
test('markNotified prunes old days', () => {
  let log = markNotified({}, '2026-03-01', ['tiktok'], 1);
  log = markNotified(log, '2026-03-10', ['tiktok'], 2);
  assert.deepEqual(Object.keys(log), ['2026-03-10']);
});

const P = (...ids) => Object.fromEntries(ids.map((i) => [i, { s: 'posted', at: 1 }]));
test('streaks', () => {
  const r = { '2026-03-08': P('linkedin'), '2026-03-09': P('tiktok'), '2026-03-10': P('linkedin', 'tiktok'), '2026-03-05': P('linkedin'), '2026-03-04': P('linkedin') };
  assert.equal(currentStreak(r, '2026-03-10'), 3);
  assert.equal(currentStreak(r, '2026-03-11'), 3); // today still open: streak not broken yet
  assert.equal(currentStreak(r, '2026-03-12'), 0);
  assert.equal(longestStreak(r), 3);
});
test('period summary ignores future days and counts per platform', () => {
  const r = {
    '2026-03-09': { linkedin: { s: 'posted', at: 1 }, instagram: { s: 'skipped', at: 1 }, tiktok: { s: 'posted', at: 1 } },
    '2026-03-10': P('linkedin', 'instagram', 'tiktok'),
  };
  const s = periodSummary(r, '2026-03-09', '2026-03-15', '2026-03-11');
  assert.equal(s.days, 3);
  assert.equal(s.activeDays, 2);
  assert.equal(s.posts, 5);
  assert.equal(s.skips, 1);
  assert.equal(s.perfectDays, 2);
  assert.equal(s.consistency, 67);
  assert.equal(periodSummary(r, '2026-04-01', '2026-04-30', '2026-03-11').days, 0);
  assert.deepEqual(dayCounts(r, '2026-03-09'), { posted: 2, skipped: 1, pending: 0, total: 3 });
});

test('reducer: status changes never duplicate and pending cleans up', () => {
  let s = defaultState();
  s = reducer(s, { type: 'SET_STATUS', day: '2026-03-10', pid: 'linkedin', status: 'posted', at: 5 });
  s = reducer(s, { type: 'SET_STATUS', day: '2026-03-10', pid: 'linkedin', status: 'posted', at: 6 });
  assert.equal(Object.keys(s.records).length, 1);
  assert.equal(Object.keys(s.records['2026-03-10']).length, 1);
  s = reducer(s, { type: 'SET_STATUS', day: '2026-03-10', pid: 'linkedin', status: 'skipped', at: 7 });
  assert.equal(s.records['2026-03-10'].linkedin.s, 'skipped');
  s = reducer(s, { type: 'SET_STATUS', day: '2026-03-10', pid: 'linkedin', status: 'pending', at: 8 });
  assert.deepEqual(s.records, {});
});
test('reducer: settings are validated', () => {
  let s = defaultState();
  s = reducer(s, { type: 'SET_PLATFORM', pid: 'tiktok', patch: { time: '25:99' } });
  assert.equal(s.settings.platforms.tiktok.time, '18:00');
  s = reducer(s, { type: 'SET_PLATFORM', pid: 'tiktok', patch: { time: '20:15', enabled: false } });
  assert.equal(s.settings.platforms.tiktok.time, '20:15');
  assert.equal(s.settings.platforms.tiktok.enabled, false);
  s = reducer(s, { type: 'SET_ALL_TIMES', time: '07:05' });
  assert.ok(Object.values(s.settings.platforms).every((p) => p.time === '07:05'));
  s = reducer(s, { type: 'SET_SETTINGS', patch: { theme: 'neon', rolloverHour: 99 } });
  assert.equal(s.settings.theme, 'system');
  assert.equal(s.settings.rolloverHour, 0);
});
test('sanitizeState survives hostile/corrupt input', () => {
  for (const bad of [null, 5, 'x', [], { records: 'no' }, { records: { 'not-a-day': { linkedin: { s: 'posted' } }, '2026-01-01': { evil: { s: 'posted' }, tiktok: { s: 'hacked' } } } }]) {
    const s = sanitizeState(bad);
    assert.deepEqual(s.records, {});
    assert.equal(s.settings.theme, 'system');
  }
});

import { pendingCount } from '../src/lib/reminders.js';
test('pendingCount counts only enabled, unresolved platforms', () => {
  const s = defaultSettings();
  assert.equal(pendingCount(s, {}, '2026-03-10'), 3);
  assert.equal(pendingCount(s, { '2026-03-10': { linkedin: { s: 'posted' }, tiktok: { s: 'skipped' } } }, '2026-03-10'), 1);
  s.platforms.instagram.enabled = false;
  assert.equal(pendingCount(s, { '2026-03-10': { linkedin: { s: 'posted' } } }, '2026-03-10'), 1);
  assert.equal(pendingCount(s, { '2026-03-09': { linkedin: { s: 'posted' } } }, '2026-03-10'), 2); // yesterday doesn't count
});
