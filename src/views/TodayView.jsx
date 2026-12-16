import { PLATFORMS } from '../lib/platforms.js';
import { dayCounts, currentStreak } from '../lib/stats.js';
import { fmtLong } from '../lib/dates.js';
import { notificationSupport } from '../lib/notify.js';
import PlatformCard from '../components/PlatformCard.jsx';
import ProgressCard from '../components/ProgressCard.jsx';
import { useToast, BellIcon } from '../components/ui.jsx';

function greeting(now, name) {
  const h = new Date(now).getHours();
  const part = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name}` : part;
}

function subline(c) {
  if (!c.total) return 'Enable a platform in Settings to get started.';
  if (c.pending === 0) return c.posted ? 'Everything is handled. Nice work.' : 'You skipped everything today. Rest well.';
  if (c.posted === 0) return `${c.pending} to go. One small post is enough to start.`;
  return `${c.pending} left. You are on a roll.`;
}

export default function TodayView({ store, now, today, goSettings }) {
  const { state, setStatus } = store;
  const toast = useToast();
  const { settings, records } = state;
  const active = PLATFORMS.filter((p) => settings.platforms[p.id].enabled);
  const counts = dayCounts(records, today, active.map((p) => p.id));
  const streak = currentStreak(records, today);
  const sup = notificationSupport();
  const needsNotif = settings.reminders.enabled && active.length && sup.permission !== 'granted';

  const change = (p, status) => {
    const prev = records[today]?.[p.id]?.s ?? 'pending';
    setStatus(today, p.id, status);
    navigator.vibrate?.(10);
    const msg = { posted: `${p.name} marked as posted`, skipped: `${p.name} skipped for today`, pending: `${p.name} back to pending` }[status];
    toast(msg, { undo: () => setStatus(today, p.id, prev) });
  };

  return (
    <div className="space-y-4">
      <header className="anim-rise px-1 pt-2">
        <p className="text-[13px] font-semibold tracking-wide text-muted uppercase" data-testid="date">{fmtLong(today)}</p>
        <h1 className="mt-1 text-[32px] leading-[1.1] font-bold tracking-tight" data-testid="greeting">{greeting(now, settings.name)}</h1>
        <p className="mt-1.5 text-[15px] text-muted">{subline(counts)}</p>
      </header>

      <ProgressCard counts={counts} streak={streak} />

      {needsNotif ? (
        <button onClick={goSettings} className="press anim-rise flex w-full items-center gap-3 rounded-[20px] bg-card p-3.5 text-left shadow-card">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-bg"><BellIcon size={18} /></span>
          <span className="flex-1">
            <span className="block text-[14px] font-semibold">
              {sup.state === 'needs-install' ? 'Add to Home Screen to get reminders' : sup.state === 'unsupported' ? 'Notifications unavailable here' : 'Turn on notifications'}
            </span>
            <span className="block text-[12.5px] text-muted">
              {sup.state === 'needs-install' ? 'iPhone only allows notifications for installed apps.' : 'Reminders appear in-app until you allow them.'}
            </span>
          </span>
        </button>
      ) : null}

      <div className="space-y-3.5" data-testid="cards">
        {active.map((p, i) => (
          <PlatformCard
            key={p.id}
            index={i}
            platform={p}
            record={records[today]?.[p.id]}
            settings={settings.platforms[p.id] && { ...settings.platforms[p.id], reminders: settings.reminders }}
            onChange={(s) => change(p, s)}
          />
        ))}
        {!active.length && (
          <div className="rounded-[24px] bg-card p-6 text-center text-muted shadow-card">
            All platforms are switched off.{' '}
            <button className="font-semibold text-ink underline" onClick={goSettings}>Open Settings</button>
          </div>
        )}
      </div>
    </div>
  );
}
