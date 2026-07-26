import { useEffect, useState } from 'react';
import { useStore } from '@/store';
import { daysSince } from '@/lib/format';
import MapScreen from '@/screens/MapScreen';
import ThisMonth from '@/screens/ThisMonth';
import Accounts from '@/screens/Accounts';
import Future from '@/screens/Future';

type Tab = 'map' | 'month' | 'accounts' | 'future';

const TABS: { id: Tab; label: string; icon: JSX.Element }[] = [
  { id: 'map', label: 'Map', icon: <FlowIcon /> },
  { id: 'month', label: 'This Month', icon: <CalIcon /> },
  { id: 'accounts', label: 'Accounts', icon: <WalletIcon /> },
  { id: 'future', label: 'Future', icon: <TrendIcon /> },
];

export default function App() {
  const { loaded, data, init } = useStore();
  const [tab, setTab] = useState<Tab>('map');

  useEffect(() => { void init(); }, [init]);
  useEffect(() => { if (data) document.documentElement.dataset.theme = data.settings.theme; }, [data?.settings.theme]);

  if (!loaded || !data) {
    return <div className="h-full flex items-center justify-center text-dim"><div className="animate-in text-center"><div className="num text-2xl" style={{ color: 'var(--accent)' }}>£</div><p className="mt-2">Loading…</p></div></div>;
  }

  return (
    <div className="min-h-full flex flex-col">
      <Header />
      <EvictionBanner />
      <main className="flex-1 w-full max-w-3xl mx-auto p-3 sm:p-5 pb-28">
        {tab === 'map' && <MapScreen />}
        {tab === 'month' && <ThisMonth />}
        {tab === 'accounts' && <Accounts />}
        {tab === 'future' && <Future />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-app safe-b" style={{ background: 'var(--bg-elev)' }}>
        <div className="max-w-3xl mx-auto flex">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 flex flex-col items-center gap-1 py-2.5 text-[0.68rem] ${tab === t.id ? 'text-income' : 'text-dim'}`} aria-current={tab === t.id}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Header() {
  const { data, updateSettings, saveStatus, lastExportedISO, fsSupported, hasFileHandle, connectFile } = useStore();
  const s = data!.settings;
  const days = daysSince(lastExportedISO);
  const exportTone = days === null || days >= 7 ? 'text-essential' : days >= 3 ? 'text-fun' : 'text-dim';
  return (
    <header className="sticky top-0 z-10 border-b border-app safe-t" style={{ background: 'var(--bg-elev)' }}>
      <div className="max-w-3xl mx-auto flex items-center gap-3 px-3 sm:px-5 py-2">
        <div className="font-semibold text-sm flex items-center gap-1.5 mr-auto"><span className="num" style={{ color: 'var(--accent)' }}>£</span> Money Map</div>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="w-2 h-2 rounded-full" style={{ background: saveStatus === 'saved' ? '#2fb67c' : saveStatus === 'saving' ? '#f5a524' : saveStatus === 'denied' ? '#e5484d' : '#64708a' }} />
          {fsSupported && !hasFileHandle && <button className="text-savings underline" onClick={() => void connectFile()}>connect file</button>}
        </div>
        <span className={`text-xs num ${exportTone}`} title="Last backup export">{days === null ? 'no backup' : days === 0 ? 'saved today' : `${days}d ago`}</span>
        <div className="inline-flex rounded-lg p-0.5" style={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)' }}>
          {(['visual', 'numbers'] as const).map((m) => (
            <button key={m} onClick={() => void updateSettings({ displayMode: m })} className="rounded-md px-2 py-0.5 text-xs capitalize" style={s.displayMode === m ? { background: 'var(--accent)', color: '#04120c', fontWeight: 600 } : { color: 'var(--dim)' }}>{m === 'visual' ? 'Charts' : 'Numbers'}</button>
          ))}
        </div>
        <button className="btn px-2 py-1 text-xs" onClick={() => void updateSettings({ theme: s.theme === 'dark' ? 'light' : 'dark' })} aria-label="Toggle theme">{s.theme === 'dark' ? '☀' : '☾'}</button>
      </div>
    </header>
  );
}

function EvictionBanner() {
  const { persistGranted, lastExportedISO } = useStore();
  const [dismissed, setDismissed] = useState(() => Date.now() - Number(sessionStorage.getItem('evict') ?? 0) < 1800_000);
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const days = daysSince(lastExportedISO);
  const atRisk = persistGranted === false || !isStandalone;
  const stale = days === null || days >= 7;
  if (dismissed || (!atRisk && !stale)) return null;
  return (
    <div className="px-3 sm:px-5">
      <div className="max-w-3xl mx-auto my-2 rounded-xl p-3 text-sm flex items-start gap-3" style={{ background: 'rgba(245,165,36,0.1)', border: '1px solid rgba(245,165,36,0.35)' }}>
        <span className="text-fun text-lg leading-none">!</span>
        <p className="flex-1 text-dim">
          {!isStandalone && 'Add this to your Home Screen (Share → Add to Home Screen) — iOS wipes uninstalled site data after ~7 days. '}
          {stale && 'Export a JSON backup to OneDrive from the Accounts screen.'}
        </p>
        <button className="text-faint text-lg leading-none" aria-label="Dismiss" onClick={() => { sessionStorage.setItem('evict', String(Date.now())); setDismissed(true); }}>×</button>
      </div>
    </div>
  );
}

// --- tiny inline nav icons (no emoji as iconography) ---
function FlowIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="4" rx="1" /><rect x="4" y="17" width="6" height="4" rx="1" /><rect x="14" y="17" width="6" height="4" rx="1" /><path d="M12 7v4M12 11H7v6M12 11h5v6" /></svg>; }
function CalIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /></svg>; }
function WalletIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 7h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /><path d="M3 7l2-3h11l1 3M16 13h2" /></svg>; }
function TrendIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 17l6-6 4 4 8-8" /><path d="M21 7v5h-5" /></svg>; }
