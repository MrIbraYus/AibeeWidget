import { PlatformTile } from './PlatformIcon.jsx';
import StatusPill from './StatusPill.jsx';
import { CheckIcon, SkipIcon, UndoIcon } from './ui.jsx';
import { fmtClock, fmtTime12 } from '../lib/dates.js';

function Btn({ children, onClick, primary, accent, label, testid }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      data-testid={testid}
      className={`press flex items-center justify-center gap-1.5 rounded-[14px] px-2 py-3 text-[15px] font-semibold whitespace-nowrap ${
        primary ? 'flex-[1.35] text-white' : 'flex-1 bg-card2 text-ink'
      }`}
      style={primary ? { background: accent } : undefined}
    >
      {children}
    </button>
  );
}

export default function PlatformCard({ platform, record, settings, onChange, index }) {
  const status = record?.s ?? 'pending';
  const accent = platform.color;
  const rem = settings.reminders.enabled && settings.reminder;
  return (
    <article
      className="anim-rise overflow-hidden rounded-[24px] bg-card p-4 shadow-card"
      style={{ '--accent': accent, animationDelay: `${index * 60}ms` }}
      data-platform={platform.id}
      data-status={status}
      aria-label={`${platform.name}: ${status}`}
    >
      <div className="flex items-center gap-3.5">
        <PlatformTile platform={platform} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-tight font-semibold tracking-tight">{platform.name}</h3>
          <p className="mt-0.5 truncate text-[13px] text-muted">
            {status === 'posted' && record.at
              ? `Posted at ${fmtClock(record.at)}`
              : status === 'skipped'
                ? 'Taking today off'
                : rem
                  ? `Reminder at ${fmtTime12(settings.time)}`
                  : 'Reminders off'}
          </p>
        </div>
        <StatusPill status={status} />
      </div>

      <div className="mt-4 flex gap-2.5" key={status}>
        {status === 'pending' && (
          <>
            <Btn primary accent={accent} onClick={() => onChange('posted')} testid={`post-${platform.id}`}>
              <CheckIcon size={18} /> Mark as Posted
            </Btn>
            <Btn onClick={() => onChange('skipped')} testid={`skip-${platform.id}`}>
              <SkipIcon size={16} /> Skip Today
            </Btn>
          </>
        )}
        {status === 'posted' && (
          <>
            <Btn onClick={() => onChange('pending')} testid={`undo-${platform.id}`}>
              <UndoIcon size={16} /> Undo
            </Btn>
            <Btn onClick={() => onChange('skipped')} testid={`switch-skip-${platform.id}`}>
              <SkipIcon size={16} /> Skip instead
            </Btn>
          </>
        )}
        {status === 'skipped' && (
          <>
            <Btn onClick={() => onChange('pending')} testid={`undo-${platform.id}`}>
              <UndoIcon size={16} /> Undo Skip
            </Btn>
            <Btn primary accent={accent} onClick={() => onChange('posted')} testid={`switch-post-${platform.id}`}>
              <CheckIcon size={18} /> Mark as Posted
            </Btn>
          </>
        )}
      </div>
    </article>
  );
}
