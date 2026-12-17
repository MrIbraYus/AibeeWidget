import { useRef, useState } from 'react';
import { PLATFORMS } from '../lib/platforms.js';
import { PlatformTile } from '../components/PlatformIcon.jsx';
import { Card, Divider, Row, SectionLabel, Segmented, Toggle, useToast } from '../components/ui.jsx';
import { notificationSupport, requestPermission, showTest } from '../lib/notify.js';
import { disablePush, enablePush, pushSupported, normalizeServerUrl, sendTestPush } from '../lib/push.js';
import { sanitizeState } from '../lib/storage.js';
import { useInstallPrompt } from '../hooks/useInstallPrompt.js';

const TimeInput = ({ value, onChange, label }) => (
  <input
    type="time"
    aria-label={label}
    value={value}
    onChange={(e) => e.target.value && onChange(e.target.value)}
    className="rounded-xl bg-card2 px-3 py-1.5 text-right tabular-nums"
  />
);

function Help({ tone = 'info', children }) {
  return (
    <p className={`mx-4 mb-3 rounded-xl px-3 py-2.5 text-[13px] leading-snug ${tone === 'warn' ? 'bg-warn/12 text-ink' : 'bg-card2 text-muted'}`}>{children}</p>
  );
}

/* ---------- platform schedule ---------- */
function PlatformSettings({ store }) {
  const { state, dispatch } = store;
  const { settings } = state;
  const [all, setAll] = useState('09:00');
  const set = (pid, patch) => dispatch({ type: 'SET_PLATFORM', pid, patch });
  const toast = useToast();
  return (
    <>
      <SectionLabel>Platforms & reminder times</SectionLabel>
      <div className="space-y-3">
        {PLATFORMS.map((p) => {
          const s = settings.platforms[p.id];
          const reminderOn = settings.reminders.enabled && s.enabled && s.reminder;
          return (
            <Card key={p.id} className="overflow-hidden" data-testid={`settings-${p.id}`}>
              <Row>
                <span className="flex items-center gap-3">
                  <PlatformTile platform={p} size={36} icon={18} />
                  <span className="text-[16px] font-semibold">{p.name}</span>
                </span>
                <Toggle label={`Track ${p.name}`} checked={s.enabled} onChange={(v) => set(p.id, { enabled: v })} accent={p.color} />
              </Row>
              <div className={`grid transition-all duration-300 ${s.enabled ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-40'}`}>
                <div className="overflow-hidden">
                  <Divider />
                  <Row>
                    <span className="text-[15px]">Remind me</span>
                    <Toggle label={`${p.name} reminder`} checked={s.reminder} onChange={(v) => set(p.id, { reminder: v })} accent={p.color} />
                  </Row>
                  <Divider />
                  <Row>
                    <span className={`text-[15px] ${s.reminder ? '' : 'text-muted'}`}>Reminder time</span>
                    <TimeInput label={`${p.name} reminder time`} value={s.time} onChange={(v) => set(p.id, { time: v })} />
                  </Row>
                  {!reminderOn && s.enabled && s.reminder && !settings.reminders.enabled && (
                    <Help>All reminders are paused (see Notifications below).</Help>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
        <Card>
          <Row>
            <span className="text-[15px]">Same time for all</span>
            <span className="flex items-center gap-2">
              <TimeInput label="Time for all platforms" value={all} onChange={setAll} />
              <button
                className="press rounded-xl bg-ink px-3.5 py-1.5 text-[14px] font-semibold text-bg"
                onClick={() => {
                  store.dispatch({ type: 'SET_ALL_TIMES', time: all });
                  toast('Reminder time applied to all platforms');
                }}
              >
                Apply
              </button>
            </span>
          </Row>
        </Card>
      </div>
    </>
  );
}

/* ---------- notifications ---------- */
function Notifications({ store }) {
  const { state, dispatch } = store;
  const { settings } = state;
  const toast = useToast();
  const [, force] = useState(0);
  const sup = notificationSupport();
  const rem = settings.reminders;
  const patch = (p) => dispatch({ type: 'SET_REMINDERS', patch: p });

  const enable = async () => {
    const res = await requestPermission();
    force((n) => n + 1);
    if (res === 'granted') {
      toast('Notifications enabled');
      showTest(rem.silent);
    } else if (res === 'denied') toast('Blocked. Re-enable in system settings.');
  };

  const permLabel = { granted: 'Allowed', denied: 'Blocked', default: 'Not asked yet' }[sup.permission] ?? 'Unknown';

  return (
    <>
      <SectionLabel>Notifications</SectionLabel>
      <Card className="pb-0.5">
        <Row>
          <span>
            <span className="block text-[15px]">Daily reminders</span>
            <span className="block text-[12.5px] text-muted">Master switch for every platform</span>
          </span>
          <Toggle label="Daily reminders" checked={rem.enabled} onChange={(v) => patch({ enabled: v })} />
        </Row>
        <Divider />
        <div className="px-4 py-3">
          <p className="mb-2 text-[15px]">If still pending, remind me again</p>
          <Segmented
            size="sm"
            label="Follow-up interval"
            value={rem.followUpMinutes}
            onChange={(v) => patch({ followUpMinutes: v })}
            options={[{ value: 0, label: 'Never' }, { value: 30, label: '30m' }, { value: 60, label: '1h' }, { value: 120, label: '2h' }]}
          />
          <p className="mt-2 text-[12.5px] text-muted">Up to 3 follow-ups, and only for platforms that are still pending. Posting or skipping stops them instantly.</p>
        </div>
        <Divider />
        <Row>
          <span>
            <span className="block text-[15px]">Icon badge</span>
            <span className="block text-[12.5px] text-muted">Show how many platforms are still pending</span>
          </span>
          <Toggle label="Icon badge" checked={settings.badge} onChange={(v) => dispatch({ type: 'SET_SETTINGS', patch: { badge: v } })} />
        </Row>
        <Divider />
        <Row>
          <span className="text-[15px]">Silent notifications</span>
          <Toggle label="Silent notifications" checked={rem.silent} onChange={(v) => patch({ silent: v })} />
        </Row>
        <Divider />
        <Row>
          <span>
            <span className="block text-[15px]">Permission</span>
            <span className={`block text-[12.5px] ${sup.permission === 'denied' ? 'text-warn' : 'text-muted'}`} data-testid="perm-state">{sup.state === 'ready' ? permLabel : sup.state === 'needs-install' ? 'Install required' : 'Unsupported'}</span>
          </span>
          {sup.state === 'ready' && sup.permission !== 'granted' && sup.permission !== 'denied' && (
            <button onClick={enable} data-testid="enable-notifs" className="press rounded-xl bg-ink px-4 py-2 text-[14px] font-semibold text-bg">Enable</button>
          )}
          {sup.permission === 'granted' && (
            <button
              data-testid="test-notif"
              onClick={async () => toast((await showTest(rem.silent)) ? 'Test notification sent' : 'Could not send. Is the app installed?')}
              className="press rounded-xl bg-card2 px-4 py-2 text-[14px] font-semibold"
            >
              Send test
            </button>
          )}
        </Row>
        {sup.state === 'needs-install' && (
          <Help tone="warn">
            <b>iPhone note:</b> Safari only exposes notifications to apps added to the Home Screen (iOS 16.4 or later). Tap Share, then <b>Add to Home Screen</b>, open Cadence from the new icon, and come back here to tap Enable.
          </Help>
        )}
        {sup.state === 'unsupported' && <Help tone="warn">This browser cannot show notifications. Reminders will still appear as in-app banners while the app is open.</Help>}
        {sup.permission === 'denied' && <Help tone="warn">Notifications are blocked for this app. Allow them in your device or browser settings (iPhone: Settings → Notifications → Cadence).</Help>}
      </Card>
      <Card className="mt-3 pb-0.5">
        <Help>
          <b>How reliable is this?</b> Reminders fire on time while Cadence is open or recently used in the background. A phone freezes idle web apps, so for a notification when the app is fully closed you need <b>Background push</b>, which requires a small server (below).
        </Help>
      </Card>
    </>
  );
}

/* ---------- background push ---------- */
function PushSettings({ store }) {
  const { state, dispatch } = store;
  const { push } = state.settings;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const sup = notificationSupport();
  const supported = pushSupported();

  const turnOn = async () => {
    setBusy(true);
    setErr('');
    try {
      if (!push.serverUrl) throw new Error('Enter your push server URL first.');
      dispatch({ type: 'SET_PUSH', patch: { serverUrl: normalizeServerUrl(push.serverUrl) } });
      const perm = await requestPermission();
      if (perm !== 'granted') throw new Error('Allow notifications first.');
      await enablePush(normalizeServerUrl(push.serverUrl), state);
      dispatch({ type: 'SET_PUSH', patch: { enabled: true } });
      toast('Background push is on');
    } catch (e) {
      setErr(e.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  const testPush = async () => {
    setBusy(true);
    setErr('');
    try {
      await sendTestPush(push.serverUrl);
      toast('Test push sent. Close the app and wait a few seconds.');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush(push.serverUrl);
    } catch {
      /* server may be offline: local unsubscribe still happens */
    }
    dispatch({ type: 'SET_PUSH', patch: { enabled: false } });
    setBusy(false);
    toast('Background push is off');
  };

  return (
    <>
      <SectionLabel>Background push (advanced)</SectionLabel>
      <Card className="pb-0.5">
        <div className="px-4 pt-3 pb-1">
          <label className="text-[15px]" htmlFor="push-url">Push server URL</label>
          <input
            id="push-url"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck="false"
            placeholder="cadence-push.yourname.workers.dev"
            value={push.serverUrl}
            disabled={push.enabled}
            onChange={(e) => dispatch({ type: 'SET_PUSH', patch: { serverUrl: e.target.value } })}
            className="mt-2 w-full rounded-xl bg-card2 px-3 py-2.5 disabled:opacity-60"
          />
        </div>
        <Row>
          <span className="text-[13px] text-muted" data-testid="push-state">
            {push.enabled ? 'Active. Reminders arrive even when the app is closed.' : supported ? 'Off' : 'Not supported in this browser'}
          </span>
          {push.enabled ? (
            <span className="flex gap-2">
              <button onClick={testPush} disabled={busy} data-testid="test-push" className="press rounded-xl bg-card2 px-3 py-2 text-[14px] font-semibold">Test</button>
              <button onClick={turnOff} disabled={busy} className="press rounded-xl bg-card2 px-3 py-2 text-[14px] font-semibold">Turn off</button>
            </span>
          ) : (
            <button onClick={turnOn} disabled={busy || !supported} className="press rounded-xl bg-ink px-4 py-2 text-[14px] font-semibold text-bg disabled:opacity-40">{busy ? 'Connecting…' : 'Turn on'}</button>
          )}
        </Row>
        {err && <Help tone="warn">{err}</Help>}
        {sup.ios && !sup.standalone && <Help tone="warn">On iPhone, push only works from the Home Screen app.</Help>}
        <Help>Needed for reminders while the app is closed. Deploy the free Cloudflare Worker from the README, paste its address here, then tap Turn on. Cadence only sends it your reminder times and today's posted/skipped status.</Help>
      </Card>
    </>
  );
}

/* ---------- appearance, day, data ---------- */
function General({ store }) {
  const { state, dispatch } = store;
  const { settings } = state;
  const toast = useToast();
  const fileRef = useRef(null);
  const { canInstall, install } = useInstallPrompt();
  const set = (patch) => dispatch({ type: 'SET_SETTINGS', patch });

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cadence-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importData = async (file) => {
    try {
      const raw = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object' || !raw.records) throw new Error();
      dispatch({ type: 'REPLACE', state: sanitizeState(raw) });
      toast('Backup restored');
    } catch {
      toast('That file is not a valid Cadence backup');
    }
  };
  const [confirmErase, setConfirmErase] = useState(false);

  return (
    <>
      <SectionLabel>Profile & appearance</SectionLabel>
      <Card>
        <Row>
          <label htmlFor="name" className="text-[15px]">Your name</label>
          <input id="name" value={settings.name} maxLength={40} placeholder="Optional" onChange={(e) => set({ name: e.target.value })} className="w-40 rounded-xl bg-card2 px-3 py-1.5 text-right" />
        </Row>
        <Divider />
        <div className="px-4 py-3">
          <p className="mb-2 text-[15px]">Theme</p>
          <Segmented label="Theme" value={settings.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </div>
        <Divider />
        <div className="px-4 py-3">
          <p className="mb-2 text-[15px]">Week starts on</p>
          <Segmented label="Week start" value={settings.weekStart} onChange={(v) => set({ weekStart: v })} options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />
        </div>
      </Card>

      <SectionLabel>New day</SectionLabel>
      <Card>
        <Row>
          <span>
            <span className="block text-[15px]">Statuses reset automatically</span>
            <span className="block text-[12.5px] text-muted">Every day starts with all platforms pending. Past days stay in History.</span>
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-ok/15 px-2.5 py-1 text-[12px] font-semibold text-ok">Always on</span>
        </Row>
        <Divider />
        <Row>
          <span>
            <span className="block text-[15px]">Day starts at</span>
            <span className="block text-[12.5px] text-muted">Night owl? Count posts until this hour as “yesterday”.</span>
          </span>
          <select aria-label="Day starts at" value={settings.rolloverHour} onChange={(e) => set({ rolloverHour: +e.target.value })} className="rounded-xl bg-card2 px-3 py-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h === 0 ? 'Midnight' : `${h}:00 AM`}</option>)}
          </select>
        </Row>
      </Card>

      {canInstall && (
        <>
          <SectionLabel>Install</SectionLabel>
          <Card><Row><span className="text-[15px]">Install Cadence on this device</span><button onClick={install} className="press rounded-xl bg-ink px-4 py-2 text-[14px] font-semibold text-bg">Install</button></Row></Card>
        </>
      )}

      <SectionLabel>Your data</SectionLabel>
      <Card>
        <Row><span className="text-[15px]">Export backup</span><button onClick={exportData} className="press rounded-xl bg-card2 px-4 py-2 text-[14px] font-semibold">Export</button></Row>
        <Divider />
        <Row>
          <span className="text-[15px]">Restore backup</span>
          <button onClick={() => fileRef.current?.click()} className="press rounded-xl bg-card2 px-4 py-2 text-[14px] font-semibold">Import</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden data-testid="import-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ''; }} />
        </Row>
        <Divider />
        <Row>
          <span className="text-[15px] text-[#d70015] dark:text-[#ff6961]">Erase all data</span>
          {confirmErase ? (
            <span className="flex gap-2">
              <button onClick={() => setConfirmErase(false)} className="press rounded-xl bg-card2 px-3 py-2 text-[14px] font-semibold">Cancel</button>
              <button data-testid="erase-confirm" onClick={() => { dispatch({ type: 'RESET' }); setConfirmErase(false); toast('All data erased'); }} className="press rounded-xl bg-[#d70015] px-3 py-2 text-[14px] font-semibold text-white">Erase</button>
            </span>
          ) : (
            <button data-testid="erase" onClick={() => setConfirmErase(true)} className="press rounded-xl bg-card2 px-4 py-2 text-[14px] font-semibold">Erase…</button>
          )}
        </Row>
      </Card>
      <p className="pt-2 text-center text-[12px] text-muted">Everything is stored on this device only.</p>
    </>
  );
}

export default function SettingsView({ store }) {
  return (
    <div className="space-y-2">
      <header className="anim-rise px-1 pt-2 pb-2">
        <p className="text-[13px] font-semibold tracking-wide text-muted uppercase">Make it yours</p>
        <h1 className="mt-1 text-[32px] leading-[1.1] font-bold tracking-tight">Settings</h1>
      </header>
      <PlatformSettings store={store} />
      <Notifications store={store} />
      <PushSettings store={store} />
      <General store={store} />
    </div>
  );
}
