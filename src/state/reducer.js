import { sanitizeState, sanitizeSettings } from '../lib/storage.js';
import { defaultState } from '../lib/defaults.js';

export function reducer(state, action) {
  switch (action.type) {
    case 'SET_STATUS': {
      // status: 'posted' | 'skipped' | 'pending'. Pending removes the key, so a
      // (day, platform) pair can never be duplicated or half-recorded.
      const { day, pid, status, at } = action;
      const dayRec = { ...(state.records[day] || {}) };
      if (status === 'pending') delete dayRec[pid];
      else dayRec[pid] = { s: status, at };
      const records = { ...state.records };
      if (Object.keys(dayRec).length) records[day] = dayRec;
      else delete records[day];
      return { ...state, records };
    }
    case 'SET_SETTINGS':
      return { ...state, settings: sanitizeSettings({ ...state.settings, ...action.patch }) };
    case 'SET_PLATFORM': {
      const platforms = {
        ...state.settings.platforms,
        [action.pid]: { ...state.settings.platforms[action.pid], ...action.patch },
      };
      return { ...state, settings: sanitizeSettings({ ...state.settings, platforms }) };
    }
    case 'SET_REMINDERS':
      return {
        ...state,
        settings: sanitizeSettings({
          ...state.settings,
          reminders: { ...state.settings.reminders, ...action.patch },
        }),
      };
    case 'SET_ALL_TIMES': {
      const platforms = Object.fromEntries(
        Object.entries(state.settings.platforms).map(([id, p]) => [id, { ...p, time: action.time }]),
      );
      return { ...state, settings: sanitizeSettings({ ...state.settings, platforms }) };
    }
    case 'SET_PUSH':
      return {
        ...state,
        settings: sanitizeSettings({ ...state.settings, push: { ...state.settings.push, ...action.patch } }),
      };
    case 'SET_NOTIFY_LOG':
      return { ...state, notifyLog: action.log };
    case 'REPLACE': // import, or another tab changed storage
      return sanitizeState(action.state);
    case 'RESET':
      return defaultState();
    default:
      return state;
  }
}
