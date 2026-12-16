import { useEffect, useState } from 'react';
import { dayKeyFor } from '../lib/dates.js';

/**
 * Live clock + the current day key. Re-evaluated every 15 s and whenever the app
 * returns to the foreground, so the dashboard flips to a fresh day on its own,
 * even if the phone slept through midnight.
 */
export function useNow(rolloverHour) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 15000);
    const onVis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, []);
  return { now, today: dayKeyFor(now, rolloverHour) };
}
