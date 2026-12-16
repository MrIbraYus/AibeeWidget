import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/* ---------- Toasts (with Undo) ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (message, opts = {}) => {
      const id = ++idRef.current;
      setItems([{ id, message, ...opts }]); // one at a time: the newest replaces the last
      setTimeout(() => dismiss(id), opts.undo ? 5000 : 2800);
    },
    [dismiss],
  );
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4"
        style={{ bottom: 'calc(88px + env(safe-area-inset-bottom))' }}
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="anim-rise pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl bg-[#1d1d1f]/95 py-2.5 pr-2.5 pl-4 text-[14px] text-white shadow-2xl backdrop-blur dark:bg-[#f5f5f7]/95 dark:text-black"
          >
            <span>{t.message}</span>
            {t.undo && (
              <button
                onClick={() => {
                  t.undo();
                  dismiss(t.id);
                }}
                className="press rounded-xl bg-white/15 px-3 py-1 text-[13px] font-semibold dark:bg-black/10"
              >
                Undo
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- In-app reminder banner ---------- */
export function ReminderBanner({ banner, onClose }) {
  if (!banner) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 px-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 10px)' }} role="alert">
      <div className="anim-drop mx-auto flex max-w-md items-start gap-3 rounded-[22px] border border-line bg-card/90 p-4 shadow-card backdrop-blur-xl">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-bg">
          <BellIcon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-tight">{banner.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{banner.body}</p>
        </div>
        <button onClick={onClose} className="press -mr-1 grid h-8 w-8 place-items-center rounded-full text-muted" aria-label="Dismiss reminder">
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}

/* ---------- Bottom sheet ---------- */
export function Sheet({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="anim-sheet relative w-full max-w-md rounded-t-[28px] bg-bg p-5 shadow-2xl"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
          <button onClick={onClose} className="press grid h-8 w-8 place-items-center rounded-full bg-card2 text-muted" aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Controls ---------- */
export function Toggle({ checked, onChange, label, accent }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300"
      style={{ background: checked ? accent || 'var(--ok)' : 'color-mix(in srgb, var(--muted) 35%, transparent)' }}
    >
      <span
        className="absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-md transition-transform duration-300"
        style={{ transform: checked ? 'translateX(20px)' : 'none', transitionTimingFunction: 'cubic-bezier(0.3,1.4,0.5,1)' }}
      />
    </button>
  );
}

export function Segmented({ value, onChange, options, label, size = 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[12px] bg-card2 p-[3px]">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`press flex-1 rounded-[9px] px-3 ${size === 'sm' ? 'py-1.5 text-[13px]' : 'py-2 text-[14px]'} font-medium transition-all duration-200 ${
              active ? 'bg-card text-ink shadow-sm' : 'text-muted'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const Card = ({ className = '', children, ...rest }) => (
  <section className={`rounded-[24px] bg-card shadow-card ${className}`} {...rest}>
    {children}
  </section>
);

export const SectionLabel = ({ children }) => (
  <h2 className="mb-2 px-2 text-[13px] font-semibold tracking-wide text-muted uppercase">{children}</h2>
);

export const Row = ({ children, className = '' }) => (
  <div className={`flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 ${className}`}>{children}</div>
);
export const Divider = () => <div className="mx-4 h-px bg-line" />;

/* ---------- Icons ---------- */
const svg = (d, extra = {}) =>
  function Icon({ size = 20 }) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...extra}>
        {d}
      </svg>
    );
  };
export const CheckIcon = svg(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const CloseIcon = svg(<path d="M6 6l12 12M18 6L6 18" />, {});
export const BellIcon = svg(<><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" /><path d="M10 19a2 2 0 0 0 4 0" /></>);
export const SkipIcon = svg(<><path d="M5 5l9 7-9 7z" /><path d="M19 5v14" /></>);
export const UndoIcon = svg(<><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>);
export const TodayIcon = svg(<><rect x="3.5" y="5" width="17" height="15.5" rx="4" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>);
export const ChartIcon = svg(<><path d="M5 20V10M12 20V4M19 20v-7" /></>);
export const GearIcon = svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>);
export const ChevronIcon = ({ dir = 'right', size = 18 }) =>
  svg(<path d={dir === 'right' ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} />)({ size });
export const FlameIcon = svg(<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z" />);
