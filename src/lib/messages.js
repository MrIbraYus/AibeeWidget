// Notification copy. Pure, so both the app and the push server use it.
import { platformById } from './platforms.js';

const FIRST = {
  linkedin: [
    'Share one useful idea with your network.',
    'A short post today keeps your profile warm.',
    'What did you learn this week? Post it.',
  ],
  instagram: [
    'Your audience is waiting. Post a story or a reel.',
    'One photo, one caption. Keep the streak going.',
    'Show a little behind-the-scenes today.',
  ],
  tiktok: [
    'Film one quick clip. Done is better than perfect.',
    'Time to create. A 15-second video counts.',
    'Consistency beats perfection. Post a TikTok.',
  ],
};

const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export function reminderMessage(pid, kind, dayKey) {
  const name = platformById(pid)?.name ?? pid;
  if (kind === 'followup') {
    return {
      title: `Still pending: ${name}`,
      body: 'Post it, or skip it for today. Either way I will stop nudging you.',
    };
  }
  const list = FIRST[pid] ?? ['Time to post.'];
  return { title: `Time to post on ${name}`, body: list[hash(dayKey + pid) % list.length] };
}

/** Tag is stable per day+platform so a repeated push replaces, never stacks. */
export const notificationTag = (dayKey, pid) => `cadence-${dayKey}-${pid}`;
