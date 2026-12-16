import { TodayIcon, ChartIcon, GearIcon } from './ui.jsx';

const TABS = [
  { id: 'today', label: 'Today', Icon: TodayIcon },
  { id: 'history', label: 'History', Icon: ChartIcon },
  { id: 'settings', label: 'Settings', Icon: GearIcon },
];

export default function TabBar({ tab, onChange }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/80 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Main"
    >
      <div className="mx-auto flex max-w-md px-3 pt-1.5 pb-1.5">
        {TABS.map(({ id, label, Icon }) => {
          const active = id === tab;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              aria-current={active ? 'page' : undefined}
              data-testid={`tab-${id}`}
              className={`press flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${active ? 'text-ink' : 'text-muted'}`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? 'bg-card2' : ''}`}>
                <Icon size={22} />
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
