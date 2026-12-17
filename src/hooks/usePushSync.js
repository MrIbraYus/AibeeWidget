import { useEffect } from 'react';
import { syncPush } from '../lib/push.js';

/** Keep the push server's copy of schedule + today's statuses current (debounced). */
export function usePushSync(state) {
  const { enabled, serverUrl } = state.settings.push;
  const { settings, records } = state;
  useEffect(() => {
    if (!enabled || !serverUrl) return;
    const id = setTimeout(() => syncPush(serverUrl, state).catch(() => {}), 800);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, serverUrl, settings.platforms, settings.reminders, settings.rolloverHour, settings.badge, records]);
}
