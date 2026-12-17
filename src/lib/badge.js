// App-icon badge (Badging API). Works for installed PWAs on iOS 16.4+, Android and desktop Chrome/Edge.
// On iOS the badge also needs notification permission to be granted.
export const badgeSupported = () => 'setAppBadge' in navigator;

export async function setBadge(count) {
  try {
    if (!badgeSupported()) return false;
    if (count > 0) await navigator.setAppBadge(count);
    else await navigator.clearAppBadge();
    return true;
  } catch {
    return false; // permission missing or unsupported: badge is a nicety, never an error
  }
}
