import { useEffect } from 'react';
import { pendingCount } from '../lib/reminders.js';
import { setBadge } from '../lib/badge.js';

/** Keep the icon badge equal to the number of platforms still pending today. */
export function useBadge(state, today) {
  const { settings, records } = state;
  const count = settings.badge ? pendingCount(settings, records, today) : 0;
  useEffect(() => {
    setBadge(count);
  }, [count]);
  // Re-assert when returning to the app (the OS or a push may have changed it).
  useEffect(() => {
    const onVis = () => document.visibilityState === 'visible' && setBadge(count);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [count]);
}
