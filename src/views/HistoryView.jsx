import { useMemo, useState } from 'react';
import { PLATFORMS, PLATFORM_IDS, platformById } from '../lib/platforms.js';
import { dayCounts, periodSummary, weekRange, monthRange, currentStreak, longestStreak } from '../lib/stats.js';
import {
  addDays, daysInMonth, fmtLong, fmtMonthYear, fmtShort, fmtWeekdayShort, monthStartKey, parseKey, weekdayOf,
} from '../lib/dates.js';
import { PlatformTile } from '../components/PlatformIcon.jsx';
import { Card, ChevronIcon, Segmented, Sheet, useToast } from '../components/ui.jsx';

const pad = (n) => String(n).padStart(2, '0');

/* ---- one calendar cell ---- */
function DayCell({ day, today, records, ids, onOpen }) {
  const future = day > today;
  const c = dayCounts(records, day, ids);
  const perfect = c.posted > 0 && c.pending === 0 && !future;
  const isToday = day === today;
  return (
    <button
      onClick={() => onOpen(day)}
      data-testid={`day-${day}`}
      data-posted={c.posted}
      aria-label={`${fmtLong(day)}: ${c.posted} posted, ${c.skipped} skipped`}
      className={`press relative flex aspect-[1/1.12] flex-col items-center justify-center gap-1 rounded-2xl text-[15px] font-medium tabular-nums ${
        future ? 'text-muted/50' : ''
      } ${perfect ? 'bg-ok/12' : c.posted ? 'bg-card2' : ''}`}
      style={isToday ? { boxShadow: 'inset 0 0 0 2px var(--ink)' } : undefined}
    >
      <span>{parseKey(day).d}</span>
      <span className="flex h-2 gap-[3px]">
        {PLATFORMS.map((p) => {
          const s = records[day]?.[p.id]?.s;
          return (
            <i
              key={p.id}
              className="block h-[7px] w-[7px] rounded-full"
              style={
                s === 'posted'
                  ? { background: p.color }
                  : s === 'skipped'
                    ? { boxShadow: `inset 0 0 0 1.5px ${p.color}`, opacity: 0.6 }
                    : { background: 'var(--line)' }
              }
            />
          );
        })}
      </span>
    </button>
  );
}

/* ---- calendar ---- */
function Calendar({ ym, setYm, today, records, ids, weekStart, onOpen }) {
  const { y, m } = ym;
  const lead = (weekdayOf(monthStartKey(y, m)) - weekStart + 7) % 7;
  const n = daysInMonth(y, m);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`)];
  const heads = Array.from({ length: 7 }, (_, i) => fmtWeekdayShort(addDays('2024-01-07', weekStart + i)).slice(0, 2));
  const step = (d) => {
    const t = new Date(y, m - 1 + d, 1);
    setYm({ y: t.getFullYear(), m: t.getMonth() + 1 });
  };
  const { y: ty, m: tm } = parseKey(today);
  const atCurrent = y === ty && m === tm;
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[19px] font-semibold tracking-tight" data-testid="month-title">{fmtMonthYear(y, m)}</h2>
        <div className="flex items-center gap-1.5">
          {!atCurrent && (
            <button onClick={() => setYm({ y: ty, m: tm })} className="press rounded-full bg-card2 px-3 py-1.5 text-[13px] font-semibold">Today</button>
          )}
          <button onClick={() => step(-1)} aria-label="Previous month" data-testid="prev-month" className="press grid h-9 w-9 place-items-center rounded-full bg-card2"><ChevronIcon dir="left" /></button>
          <button onClick={() => step(1)} aria-label="Next month" data-testid="next-month" className="press grid h-9 w-9 place-items-center rounded-full bg-card2"><ChevronIcon /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] font-semibold text-muted">
        {heads.map((h, i) => <span key={i} className="pb-1">{h}</span>)}
      </div>
      <div key={`${y}-${m}`} className="anim-fade grid grid-cols-7 gap-1">
        {cells.map((d, i) => (d ? <DayCell key={d} day={d} {...{ today, records, ids, onOpen }} /> : <span key={`b${i}`} />))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] text-muted">
        {PLATFORMS.map((p) => (
          <span key={p.id} className="flex items-center gap-1.5"><i className="block h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
        ))}
        <span className="flex items-center gap-1.5"><i className="block h-2 w-2 rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--muted)' }} />Skipped</span>
      </div>
    </Card>
  );
}

/* ---- summary ---- */
function Tile({ value, label, testid }) {
  return (
    <div className="rounded-2xl bg-card2 px-3 py-3">
      <p className="text-[24px] leading-none font-semibold tabular-nums" data-testid={testid}>{value}</p>
      <p className="mt-1.5 text-[12px] text-muted">{label}</p>
    </div>
  );
}

function WeekChart({ from, today, records }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="mt-4 flex h-[92px] items-end gap-2" role="img" aria-label="Posts per day this week">
      {days.map((d) => {
        const future = d > today;
        const posted = PLATFORMS.filter((p) => records[d]?.[p.id]?.s === 'posted');
        return (
          <div key={d} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <div className="flex w-full flex-1 flex-col justify-end gap-[3px]">
              {posted.length === 0 && <div className={`h-[6px] w-full rounded-full bg-line ${future ? 'opacity-40' : ''}`} />}
              {posted.map((p) => (
                <div key={p.id} className="anim-rise w-full rounded-md" style={{ background: p.color, height: '31%' }} title={p.name} />
              ))}
            </div>
            <span className={`text-[11.5px] ${d === today ? 'font-bold text-ink' : 'text-muted'}`}>{fmtWeekdayShort(d).slice(0, 3)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Summary({ ym, today, records, weekStart }) {
  const [range, setRange] = useState('week');
  const wk = weekRange(today, weekStart);
  const mo = monthRange(ym.y, ym.m);
  const { from, to } = range === 'week' ? wk : mo;
  const sum = useMemo(() => periodSummary(records, from, to, today), [records, from, to, today]);
  const future = from > today;
  const streak = currentStreak(records, today);
  return (
    <Card className="p-4" data-testid="summary">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight">Activity</h2>
          <p className="text-[13px] text-muted">{range === 'week' ? `${fmtShort(from)} – ${fmtShort(to)}` : fmtMonthYear(ym.y, ym.m)}</p>
        </div>
        <div className="w-40">
          <Segmented size="sm" label="Summary period" value={range} onChange={setRange} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile value={sum.posts} label="Posts published" testid="sum-posts" />
        <Tile value={future ? '–' : `${sum.consistency}%`} label="Consistency" testid="sum-consistency" />
        <Tile value={`${sum.activeDays}/${sum.days}`} label="Days with a post" testid="sum-days" />
        <Tile value={streak} label={`Current streak · best ${longestStreak(records)}`} testid="sum-streak" />
      </div>
      {range === 'week' && <WeekChart from={from} today={today} records={records} />}
      <div className="mt-4 space-y-3">
        {PLATFORMS.map((p) => {
          const b = sum.byPlatform[p.id];
          const pct = sum.days ? (b.posted / sum.days) * 100 : 0;
          return (
            <div key={p.id}>
              <div className="mb-1 flex items-baseline justify-between text-[13px]">
                <span className="font-medium">{p.name}</span>
                <span className="text-muted tabular-nums">{b.posted} posted · {b.skipped} skipped</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-card2">
                <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: p.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---- day detail / editor ---- */
function DaySheet({ day, onClose, today, records, settings, setStatus }) {
  const toast = useToast();
  if (!day) return null;
  const future = day > today;
  const list = PLATFORMS.filter((p) => settings.platforms[p.id].enabled || records[day]?.[p.id]);
  return (
    <Sheet open onClose={onClose} title={fmtLong(day)}>
      {future ? (
        <p className="rounded-2xl bg-card p-4 text-[14px] text-muted">This day has not happened yet.</p>
      ) : (
        <div className="space-y-2.5">
          {list.map((p) => {
            const s = records[day]?.[p.id]?.s ?? 'pending';
            return (
              <div key={p.id} className="rounded-2xl bg-card p-3" data-testid={`sheet-${p.id}`}>
                <div className="mb-2.5 flex items-center gap-3">
                  <PlatformTile platform={p} size={36} icon={18} />
                  <span className="text-[16px] font-semibold">{p.name}</span>
                </div>
                <Segmented
                  size="sm"
                  label={`${p.name} status`}
                  value={s}
                  onChange={(v) => {
                    setStatus(day, p.id, v);
                    toast(`${p.name} updated`);
                  }}
                  options={[{ value: 'posted', label: 'Posted' }, { value: 'skipped', label: 'Skipped' }, { value: 'pending', label: day === today ? 'Pending' : 'Missed' }]}
                />
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

export default function HistoryView({ store, today }) {
  const { state, setStatus } = store;
  const { settings, records } = state;
  const t = parseKey(today);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [open, setOpen] = useState(null);
  const ids = PLATFORM_IDS.filter((id) => settings.platforms[id].enabled);
  return (
    <div className="space-y-4">
      <header className="anim-rise px-1 pt-2">
        <p className="text-[13px] font-semibold tracking-wide text-muted uppercase">Your consistency</p>
        <h1 className="mt-1 text-[32px] leading-[1.1] font-bold tracking-tight">History</h1>
      </header>
      <div className="anim-rise"><Summary ym={ym} today={today} records={records} weekStart={settings.weekStart} /></div>
      <div className="anim-rise"><Calendar {...{ ym, setYm, today, records, ids, onOpen: setOpen, weekStart: settings.weekStart }} /></div>
      <p className="px-3 text-center text-[12.5px] text-muted">Tap any day to see or correct what you posted.</p>
      <DaySheet day={open} onClose={() => setOpen(null)} {...{ today, records, settings, setStatus }} />
    </div>
  );
}
