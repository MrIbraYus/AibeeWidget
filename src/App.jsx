import { useCallback, useEffect, useState } from 'react';
import { StoreProvider, useStore } from './state/StoreContext.jsx';
import { useNow } from './hooks/useNow.js';
import { useTheme } from './hooks/useTheme.js';
import { useReminderScheduler } from './hooks/useReminderScheduler.js';
import { usePushSync } from './hooks/usePushSync.js';
import { useBadge } from './hooks/useBadge.js';
import { ReminderBanner, ToastProvider } from './components/ui.jsx';
import TabBar from './components/TabBar.jsx';
import TodayView from './views/TodayView.jsx';
import HistoryView from './views/HistoryView.jsx';
import SettingsView from './views/SettingsView.jsx';

function Shell() {
  const store = useStore();
  const { settings } = store.state;
  const { now, today } = useNow(settings.rolloverHour);
  const [tab, setTab] = useState(() => (location.hash.slice(1) || 'today'));
  const [banner, setBanner] = useState(null);

  useTheme(settings.theme);
  useReminderScheduler(store, useCallback((b) => setBanner(b), []));
  usePushSync(store.state);
  useBadge(store.state, today);

  useEffect(() => {
    if (!['today', 'history', 'settings'].includes(tab)) setTab('today');
  }, [tab]);
  useEffect(() => {
    history.replaceState(null, '', `#${tab}`);
    window.scrollTo({ top: 0 });
  }, [tab]);
  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 9000);
    return () => clearTimeout(id);
  }, [banner]);

  // A tapped notification opens the app with ?platform=… → land on Today.
  useEffect(() => {
    if (new URLSearchParams(location.search).has('platform')) {
      setTab('today');
      history.replaceState(null, '', `${location.pathname}#today`);
    }
  }, []);

  return (
    <div className="mx-auto min-h-full max-w-md px-4 pt-safe pb-tabbar">
      <ReminderBanner banner={banner} onClose={() => setBanner(null)} />
      <main key={tab} className="anim-fade">
        {tab === 'today' && <TodayView store={store} now={now} today={today} goSettings={() => setTab('settings')} />}
        {tab === 'history' && <HistoryView store={store} today={today} />}
        {tab === 'settings' && <SettingsView store={store} />}
      </main>
      <TabBar tab={tab} onChange={setTab} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </StoreProvider>
  );
}
