import { type SVGProps, useEffect, useMemo, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { Icon } from '@/components/icons';
import { daysSince } from '@/lib/format';
import Dashboard from '@/screens/Dashboard';
import MonthlyEntry from '@/screens/MonthlyEntry';
import Transactions from '@/screens/Transactions';
import Accounts from '@/screens/Accounts';
import NetWorthScreen from '@/screens/NetWorthScreen';
import Projections from '@/screens/Projections';
import PropertyScreen from '@/screens/PropertyScreen';
import PensionScreen from '@/screens/PensionScreen';
import AlertsScreen from '@/screens/AlertsScreen';
import Insights from '@/screens/Insights';
import Settings from '@/screens/Settings';
import { QuickAdd } from '@/screens/QuickAdd';
import { EvictionBanner } from '@/components/EvictionBanner';

const NAV = [
  { to: '/', label: 'Dashboard', icon: Icon.dashboard, end: true },
  { to: '/monthly', label: 'Monthly', icon: Icon.calendar },
  { to: '/transactions', label: 'Transactions', icon: Icon.ledger },
  { to: '/accounts', label: 'Accounts', icon: Icon.wallet },
  { to: '/net-worth', label: 'Net Worth', icon: Icon.chart },
  { to: '/projections', label: 'Projections', icon: Icon.trend },
  { to: '/property', label: 'Property', icon: Icon.home },
  { to: '/pension', label: 'Pension', icon: Icon.pension },
  { to: '/alerts', label: 'Alerts', icon: Icon.bell },
  { to: '/insights', label: 'Insights', icon: Icon.bulb },
  { to: '/settings', label: 'Settings', icon: Icon.gear },
];

export default function App() {
  const { loaded, data, init } = useStore();
  const [quickAdd, setQuickAdd] = useState(false);

  useEffect(() => {
    void init();
  }, [init]);

  // Apply theme to the document root.
  useEffect(() => {
    if (data) document.documentElement.dataset.theme = data.settings.theme;
  }, [data?.settings.theme]);

  // Keyboard shortcuts (§5.0): n = new transaction.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      if (e.key === 'n') { e.preventDefault(); setQuickAdd(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (!loaded || !data) {
    return (
      <div className="h-full flex items-center justify-center text-dim">
        <div className="animate-in text-center">
          <div className="num text-2xl mb-2">£</div>
          <p>Loading your finances…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 shrink-0 border-r border-app p-3 gap-1 sticky top-0 h-screen overflow-y-auto">
        <Brand />
        <nav className="flex flex-col gap-0.5 mt-2">
          {NAV.map((n) => (
            <NavItem key={n.to} {...n} />
          ))}
        </nav>
        <button className="btn btn-primary mt-auto flex items-center justify-center gap-2" onClick={() => setQuickAdd(true)}>
          <Icon.plus /> Quick add
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <EvictionBanner />
        <main className="flex-1 p-3 sm:p-5 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard onQuickAdd={() => setQuickAdd(true)} />} />
            <Route path="/monthly" element={<MonthlyEntry />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/net-worth" element={<NetWorthScreen />} />
            <Route path="/projections" element={<Projections />} />
            <Route path="/property" element={<PropertyScreen />} />
            <Route path="/pension" element={<PensionScreen />} />
            <Route path="/alerts" element={<AlertsScreen />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-app safe-area-bottom" style={{ background: 'var(--bg-elev)' }}>
        <div className="flex overflow-x-auto no-scrollbar">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 px-3.5 py-2 text-[0.62rem] shrink-0 ${isActive ? 'text-income' : 'text-dim'}`}
            >
              <n.icon />
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Mobile floating quick-add */}
      <button
        onClick={() => setQuickAdd(true)}
        className="lg:hidden fixed right-4 bottom-20 z-20 btn btn-primary rounded-full w-14 h-14 flex items-center justify-center shadow-lg safe-area-bottom"
        aria-label="Quick add transaction"
      >
        <Icon.plus width={26} height={26} />
      </button>

      {quickAdd && <QuickAdd onClose={() => setQuickAdd(false)} />}
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-2 py-1">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center num font-bold" style={{ background: 'var(--bg-elev2)', color: 'var(--accent)' }}>£</div>
      <div className="leading-tight">
        <div className="font-semibold text-sm">Command Centre</div>
        <div className="text-[0.65rem] text-faint">local · offline · yours</div>
      </div>
    </div>
  );
}

function NavItem({ to, label, icon: I, end }: { to: string; label: string; icon: (p: SVGProps<SVGSVGElement>) => JSX.Element; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition ${isActive ? '' : 'text-dim hover:text-current'}`}
      style={({ isActive }: { isActive: boolean }) => (isActive ? { background: 'var(--bg-elev2)', color: 'var(--text)', fontWeight: 600 } : {})}
    >
      <I />
      {label}
    </NavLink>
  );
}

function Header() {
  const { data, saveStatus, saveDetail, lastExportedISO, fsSupported, hasFileHandle, updateSettings, undo, undoStack, connectFile, reconnectPermission } = useStore();
  const settings = data!.settings;
  const exportedDays = useMemo(() => daysSince(lastExportedISO), [lastExportedISO]);

  const exportTone = exportedDays === null || exportedDays >= 7 ? 'text-essential' : exportedDays >= 3 ? 'text-discretionary' : 'text-dim';

  return (
    <header className="sticky top-0 z-10 border-b border-app safe-area-top" style={{ background: 'var(--bg-elev)' }}>
      <div className="flex items-center gap-3 px-3 sm:px-5 py-2 max-w-6xl mx-auto flex-wrap">
        <div className="lg:hidden font-semibold text-sm mr-auto flex items-center gap-2">
          <span className="num" style={{ color: 'var(--accent)' }}>£</span> Command Centre
        </div>

        {/* Save status */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs mr-auto">
          <SaveDot status={saveStatus} />
          <span className="text-dim">{saveLabel(saveStatus, fsSupported, hasFileHandle)}</span>
          {saveStatus === 'error' && (
            <button className="text-savings underline" onClick={() => void reconnectPermission()}>reconnect</button>
          )}
          {fsSupported && !hasFileHandle && (
            <button className="text-savings underline" onClick={() => void connectFile()}>connect file</button>
          )}
        </div>

        {/* Last exported */}
        <div className={`text-xs num ${exportTone}`} title="Last time you exported a backup">
          exported {exportedDays === null ? 'never' : exportedDays === 0 ? 'today' : `${exportedDays}d ago`}
        </div>

        <button className="btn px-2 py-1" onClick={() => void undo()} disabled={undoStack.length === 0} aria-label="Undo" title={`Undo (${undoStack.length})`}>
          <Icon.undo />
        </button>

        <div className="hidden sm:block">
          <SegmentedDisplay value={settings.displayMode} onChange={(v) => void updateSettings({ displayMode: v })} />
        </div>

        <button
          className="btn px-2 py-1"
          onClick={() => void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          aria-label="Toggle theme"
        >
          {settings.theme === 'dark' ? <Icon.sun /> : <Icon.moon />}
        </button>
      </div>
      {/* Mobile display toggle row */}
      <div className="sm:hidden px-3 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs"><SaveDot status={saveStatus} /><span className="text-dim">{saveLabel(saveStatus, fsSupported, hasFileHandle)}</span></div>
        <SegmentedDisplay value={settings.displayMode} onChange={(v) => void updateSettings({ displayMode: v })} />
      </div>
      {saveStatus === 'error' && saveDetail && (
        <div className="text-xs text-essential px-3 sm:px-5 pb-1 max-w-6xl mx-auto">{saveDetail}</div>
      )}
    </header>
  );
}

function SegmentedDisplay({ value, onChange }: { value: 'visual' | 'numbers'; onChange: (v: 'visual' | 'numbers') => void }) {
  return (
    <div className="inline-flex rounded-lg p-0.5" style={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)' }}>
      {(['visual', 'numbers'] as const).map((v) => (
        <button key={v} onClick={() => onChange(v)} className="rounded-md px-2.5 py-0.5 text-xs capitalize"
          style={value === v ? { background: 'var(--accent)', color: '#04120c', fontWeight: 600 } : { color: 'var(--text-dim)' }}>
          {v}
        </button>
      ))}
    </div>
  );
}

function SaveDot({ status }: { status: string }) {
  const colour = status === 'saved' ? '#2fb67c' : status === 'saving' ? '#f5a524' : status === 'error' ? '#e5484d' : '#64708a';
  return <span className="inline-block w-2 h-2 rounded-full" style={{ background: colour }} />;
}

function saveLabel(status: string, fsSupported: boolean, hasHandle: boolean): string {
  if (status === 'saving') return 'auto-saving…';
  if (status === 'saved') return 'auto-saved';
  if (status === 'error') return 'save failed';
  if (!fsSupported) return 'stored on device';
  if (!hasHandle) return 'file not connected';
  return 'ready';
}
