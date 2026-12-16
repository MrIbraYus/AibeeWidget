import { useEffect, useRef } from 'react';
import { dueReminders, markNotified } from '../lib/reminders.js';
import { showReminder, canShowSystemNotification, closeReminder } from '../lib/notify.js';
import { platformById } from '../lib/platforms.js';
import { reminderMessage } from '../lib/messages.js';

/**
 * In-app reminder scheduler. While the app (or the PWA process) is alive it checks
 * every 20 s and on every foreground/focus event:
 *  - app visible  → in-app banner (a system banner on top of the app is just noise)
 *  - app hidden   → system notification via the service worker
 * Delivered reminders are logged so each fires once (plus capped follow-ups).
 * Fully-closed-app delivery is the job of Web Push (see /server).
 */
export function useReminderScheduler(store, onBanner) {
  const ref = useRef(store);
  ref.current = store;
  const busy = useRef(false);

  useEffect(() => {
    const check = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const { state, dispatch } = ref.current;
        const nowMs = Date.now();
        const { dayKey, due } = dueReminders({
          nowMs,
          settings: state.settings,
          records: state.records,
          log: state.notifyLog,
        });
        if (!due.length) return;

        const visible = document.visibilityState === 'visible';
        const delivered = [];
        if (visible) {
          const names = due.map((d) => platformById(d.pid).name);
          const first = due[0];
          const msg = reminderMessage(first.pid, first.kind, dayKey);
          onBanner({
            title: due.length > 1 ? `Time to post: ${names.join(', ')}` : msg.title,
            body: due.length > 1 ? 'Mark each as posted or skip it for today.' : msg.body,
          });
          delivered.push(...due.map((d) => d.pid));
        } else if (canShowSystemNotification()) {
          for (const d of due) {
            if (await showReminder({ pid: d.pid, dayKey, kind: d.kind, silent: state.settings.reminders.silent }))
              delivered.push(d.pid);
          }
        }
        if (delivered.length)
          dispatch({ type: 'SET_NOTIFY_LOG', log: markNotified(state.notifyLog, dayKey, delivered, nowMs) });
      } finally {
        busy.current = false;
      }
    };
    check();
    const id = setInterval(check, 20000);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', check);
    };
  }, [onBanner]);

  // Dismiss any delivered system notification once its platform is resolved.
  const records = store.state.records;
  useEffect(() => {
    const recent = Object.keys(records).sort().slice(-2); // only today/yesterday can have live notifications
    for (const day of recent) for (const pid of Object.keys(records[day])) closeReminder(day, pid);
  }, [records]);
}
