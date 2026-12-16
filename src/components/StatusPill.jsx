import { CheckIcon } from './ui.jsx';

const LOOK = {
  pending: { label: 'Pending', cls: 'bg-card2 text-muted', dot: 'bg-warn' },
  posted: { label: 'Posted', cls: 'bg-ok/15 text-ok' },
  skipped: { label: 'Skipped', cls: 'bg-card2 text-muted' },
};

export default function StatusPill({ status }) {
  const l = LOOK[status];
  return (
    <span key={status} className={`anim-pop inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${l.cls}`} data-status={status}>
      {status === 'pending' && <span className={`h-1.5 w-1.5 rounded-full ${l.dot}`} />}
      {status === 'posted' && <CheckIcon size={13} />}
      {status === 'skipped' && <span className="h-0.5 w-2.5 rounded bg-current" />}
      {l.label}
    </span>
  );
}
