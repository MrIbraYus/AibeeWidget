import { Card, FlameIcon } from './ui.jsx';

function Stat({ value, label, testid }) {
  return (
    <div className="flex-1 rounded-2xl bg-card2 px-3 py-2.5 text-center">
      <p className="text-[22px] leading-none font-semibold tabular-nums" data-testid={testid}>{value}</p>
      <p className="mt-1 text-[12px] text-muted">{label}</p>
    </div>
  );
}

export default function ProgressCard({ counts, streak }) {
  const { posted, skipped, pending, total } = counts;
  const pct = (n) => (total ? (n / total) * 100 : 0);
  const done = total > 0 && pending === 0;
  const headline = !total
    ? 'No platforms enabled'
    : done
      ? posted
        ? 'All done for today'
        : 'Day off, enjoy it'
      : `${posted} of ${total} posted`;
  return (
    <Card className="anim-rise p-5" aria-label="Today's progress">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold tracking-wide text-muted uppercase">Today's progress</p>
          <p className="mt-1 text-[24px] leading-tight font-semibold tracking-tight" data-testid="headline">{headline}</p>
        </div>
        {streak > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-warn/15 px-3 py-1.5 text-[13px] font-semibold text-warn" title="Days in a row with at least one post">
            <FlameIcon size={15} />
            <span><span data-testid="streak">{streak}</span>-day streak</span>
          </span>
        )}
      </div>

      <div
        className="mt-4 flex h-3 overflow-hidden rounded-full bg-card2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={posted + skipped}
        aria-label="Platforms resolved today"
      >
        <div className="h-full bg-gradient-to-r from-[#0A66C2] via-[#E1306C] to-[#0A9DA8] transition-[width] duration-700 ease-out" style={{ width: `${pct(posted)}%` }} data-testid="bar-posted" />
        <div className="h-full bg-muted/35 transition-[width] duration-700 ease-out" style={{ width: `${pct(skipped)}%` }} />
      </div>

      <div className="mt-4 flex gap-2.5">
        <Stat value={posted} label="Completed" testid="n-completed" />
        <Stat value={pending} label="Remaining" testid="n-remaining" />
        <Stat value={skipped} label="Skipped" testid="n-skipped" />
      </div>
    </Card>
  );
}
