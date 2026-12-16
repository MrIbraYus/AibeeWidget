import { reminderMessage, notificationTag } from './messages.js';

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/** What can this browser do right now? Drives the explanatory UI in Settings. */
export function notificationSupport() {
  const hasSW = 'serviceWorker' in navigator;
  const hasNotif = 'Notification' in window;
  const hasPush = 'PushManager' in window;
  const ios = isIOS();
  const standalone = isStandalone();
  let state; // 'ready' | 'needs-install' | 'unsupported'
  if (hasSW && hasNotif) state = 'ready';
  else if (ios && !standalone) state = 'needs-install'; // iOS exposes Notification only to Home Screen apps
  else state = 'unsupported';
  return {
    state,
    hasPush,
    ios,
    standalone,
    permission: hasNotif ? Notification.permission : 'default',
  };
}

export async function requestPermission() {
  if (!('Notification' in window)) return 'unsupported';
  // Must be called from a user gesture (a tap). iOS requires this.
  return Notification.requestPermission();
}

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export const canShowSystemNotification = () =>
  'Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator;

/** showNotification can reject (revoked permission, OS quirks): report failure instead of throwing. */
async function safeShow(reg, title, opts) {
  try {
    await reg.showNotification(title, opts);
    return true;
  } catch (e) {
    console.warn('showNotification failed:', e.message);
    return false;
  }
}

/** Show a reminder through the service worker (the only route that works on iOS & Android). */
export async function showReminder({ pid, dayKey, kind, silent }) {
  const reg = await registration();
  if (!reg || !canShowSystemNotification()) return false;
  const { title, body } = reminderMessage(pid, kind, dayKey);
  return safeShow(reg, title, {
    body,
    tag: notificationTag(dayKey, pid),
    renotify: true,
    silent: !!silent,
    icon: new URL('icons/icon-192.png', document.baseURI).href,
    badge: new URL('icons/badge-96.png', document.baseURI).href,
    data: { url: `./?platform=${pid}`, pid, dayKey },
  });
}

export async function showTest(silent) {
  const reg = await registration();
  if (!reg || !canShowSystemNotification()) return false;
  return safeShow(reg, 'Cadence is set up ✓', {
    body: 'Reminders will look like this. Tap to open the app.',
    tag: 'cadence-test',
    silent: !!silent,
    icon: new URL('icons/icon-192.png', document.baseURI).href,
    badge: new URL('icons/badge-96.png', document.baseURI).href,
    data: { url: './' },
  });
}

/** Clear a delivered reminder once its platform is posted/skipped. */
export async function closeReminder(dayKey, pid) {
  try {
    const reg = await registration();
    if (!reg?.getNotifications) return;
    for (const n of await reg.getNotifications({ tag: notificationTag(dayKey, pid) })) n.close();
  } catch {
    /* best effort */
  }
}
