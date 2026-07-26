import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useStore } from '@/store';
import { Card, Field, Modal, Money, Toggle } from '@/components/ui';
import { currentNetWorth, netWorthSeries, sortedMonths } from '@/lib/derive';
import type { NetWorthFilters } from '@/lib/calc';
import { fmt } from '@/lib/format';
import { formatMonthShort } from '@/lib/dates';
import { toPence, toPounds } from '@/lib/money';
import type { Account, AccountType } from '@/types';
import { differenceInCalendarDays, parseISO } from 'date-fns';

const TYPES: AccountType[] = ['Current', 'Savings', 'CashISA', 'StocksISA', 'Crypto', 'Pension', 'Property', 'Mortgage', 'CreditCard'];

export default function Accounts() {
  const data = useStore((s) => s.data)!;
  const numbers = data.settings.displayMode === 'numbers';
  const [filters, setFilters] = useState<NetWorthFilters>({ includePension: true, includeProperty: true, liquidOnly: false });
  const [edit, setEdit] = useState<Account | null>(null);

  const nw = useMemo(() => currentNetWorth(data, filters), [data, filters]);
  const series = useMemo(() => netWorthSeries(data, filters), [data, filters]);
  const chart = series.map((p) => ({ month: formatMonthShort(p.month), value: toPounds(p.value) }));

  const months = sortedMonths(data);
  const cur = months[months.length - 1];
  const prev = months[months.length - 2];
  const changeFor = (id: string) => {
    if (!cur) return 0;
    const now = cur.accountBalances.find((b) => b.accountId === id)?.balance ?? data.accounts.find((a) => a.id === id)!.balance;
    const before = prev?.accountBalances.find((b) => b.accountId === id)?.balance ?? now;
    return now - before;
  };

  const grouped = new Map<AccountType, Account[]>();
  for (const a of data.accounts) if (!a.archived) grouped.set(a.type, [...(grouped.get(a.type) ?? []), a]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Accounts</h1>
        <button className="btn btn-primary" onClick={() => setEdit(newAccount())}>+ Account</button>
      </div>

      <Card>
        <div className="text-xs text-dim uppercase tracking-wide">Net worth</div>
        <Money value={nw} className="text-3xl" />
        <div className="flex flex-wrap gap-3 mt-3">
          <Toggle on={filters.includePension} onChange={(v) => setFilters((f) => ({ ...f, includePension: v }))} label={<span className="text-xs text-dim">Pension</span>} />
          <Toggle on={filters.includeProperty} onChange={(v) => setFilters((f) => ({ ...f, includeProperty: v }))} label={<span className="text-xs text-dim">Property</span>} />
          <Toggle on={filters.liquidOnly} onChange={(v) => setFilters((f) => ({ ...f, liquidOnly: v }))} label={<span className="text-xs text-dim">Liquid only</span>} />
        </div>
        {!numbers && chart.length >= 2 && (
          <div className="h-40 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2fb67c" stopOpacity={0.45} /><stop offset="100%" stopColor="#2fb67c" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--faint)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={40} />
                <Tooltip formatter={(v: number) => fmt(Math.round(v * 100))} contentStyle={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Area type="monotone" dataKey="value" stroke="#2fb67c" strokeWidth={2} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {TYPES.filter((t) => grouped.has(t)).map((type) => (
        <Card key={type} title={type}>
          <div className="divide-app">
            {grouped.get(type)!.map((acc) => {
              const change = changeFor(acc.id);
              const daysToExpiry = acc.rateExpiryDate ? differenceInCalendarDays(parseISO(acc.rateExpiryDate), new Date()) : null;
              return (
                <button key={acc.id} onClick={() => setEdit(acc)} className="w-full flex items-center justify-between gap-3 py-2.5 text-left first:pt-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: acc.colour }} /><span className="font-medium truncate">{acc.name}</span></div>
                    <div className="text-xs text-faint mt-0.5">
                      {acc.institution}
                      {acc.interestRatePct > 0 && ` · ${acc.interestRatePct}%`}
                      {daysToExpiry !== null && daysToExpiry >= 0 && <span className="text-fun"> · rate ends in {daysToExpiry}d → {acc.rateAfterExpiryPct}%</span>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <Money value={acc.balance} colour={acc.balance < 0} className="text-lg" />
                    {change !== 0 && <div><Money value={change} colour sign className="text-xs" /></div>}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      ))}

      <SettingsAndData />

      {edit && <AccountEditor account={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function newAccount(): Account {
  return { id: crypto.randomUUID(), name: '', institution: '', type: 'Savings', balance: 0, interestRatePct: 0, rateExpiryDate: null, rateAfterExpiryPct: null, includeInNetWorth: true, isLiquid: true, isPension: false, isProperty: false, colour: '#3b82f6', archived: false };
}

function AccountEditor({ account, onClose }: { account: Account; onClose: () => void }) {
  const { upsertAccount, removeAccount, data } = useStore();
  const isNew = !data!.accounts.some((a) => a.id === account.id);
  const [a, setA] = useState(account);
  const set = <K extends keyof Account>(k: K, v: Account[K]) => setA((p) => ({ ...p, [k]: v }));
  return (
    <Modal title={isNew ? 'Add account' : 'Edit account'} onClose={onClose} footer={<>{!isNew && <button className="btn btn-danger mr-auto" onClick={() => { void removeAccount(a.id); onClose(); }}>Delete</button>}<button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => { void upsertAccount({ ...a, isPension: a.type === 'Pension', isProperty: a.type === 'Property' }); onClose(); }}>Save</button></>}>
      <div className="space-y-3">
        <Field label="Name"><input className="field" value={a.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Institution"><input className="field" value={a.institution} onChange={(e) => set('institution', e.target.value)} /></Field>
          <Field label="Type"><select className="field" value={a.type} onChange={(e) => set('type', e.target.value as AccountType)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Balance (£)"><input className="field num" inputMode="decimal" defaultValue={(a.balance / 100).toString()} onChange={(e) => set('balance', toPence(e.target.value || '0'))} /></Field>
          <Field label="Rate (AER %)"><input className="field num" inputMode="decimal" defaultValue={a.interestRatePct.toString()} onChange={(e) => set('interestRatePct', Number(e.target.value) || 0)} /></Field>
          <Field label="Rate expiry"><input type="date" className="field" value={a.rateExpiryDate ?? ''} onChange={(e) => set('rateExpiryDate', e.target.value || null)} /></Field>
          <Field label="Rate after (%)"><input className="field num" inputMode="decimal" defaultValue={(a.rateAfterExpiryPct ?? '').toString()} onChange={(e) => set('rateAfterExpiryPct', e.target.value ? Number(e.target.value) : null)} /></Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={a.includeInNetWorth} onChange={(e) => set('includeInNetWorth', e.target.checked)} /> In net worth</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={a.isLiquid} onChange={(e) => set('isLiquid', e.target.checked)} /> Liquid</label>
        </div>
        <Field label="Colour"><input type="color" className="field h-10" value={a.colour} onChange={(e) => set('colour', e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function SettingsAndData() {
  const { data, updateSettings, exportNow, importText, applyImport, connectFile, fsSupported, reseed, wipe } = useStore();
  const s = data!.settings;
  const [open, setOpen] = useState(false);
  const [conflict, setConflict] = useState<Awaited<ReturnType<typeof importText>> | null>(null);
  const setS = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => void updateSettings({ [k]: v } as never);

  async function onFile(file: File) {
    const res = await importText(await file.text());
    if (res.status === 'conflict' || res.status === 'invalid') setConflict(res);
  }

  return (
    <Card title="Settings & data">
      <button className="text-sm text-savings" onClick={() => setOpen((o) => !o)}>{open ? 'Hide' : 'Show'} settings, plan & backup</button>
      {open && (
        <div className="mt-3 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Gross salary (£/yr)"><input className="field num" defaultValue={(s.grossAnnualSalary / 100).toString()} onChange={(e) => setS('grossAnnualSalary', toPence(e.target.value || '0'))} /></Field>
            <Field label="Payday"><input className="field num" defaultValue={s.payday} onChange={(e) => setS('payday', Number(e.target.value) || 24)} /></Field>
            <Field label="Pension employee %"><input className="field num" defaultValue={(s.pensionEmployeePct * 100).toString()} onChange={(e) => setS('pensionEmployeePct', (Number(e.target.value) || 0) / 100)} /></Field>
            <Field label="Pension employer %"><input className="field num" defaultValue={(s.pensionEmployerPct * 100).toString()} onChange={(e) => setS('pensionEmployerPct', (Number(e.target.value) || 0) / 100)} /></Field>
            <Field label="Inflation %"><input className="field num" defaultValue={s.inflationPct} onChange={(e) => setS('inflationPct', Number(e.target.value) || 0)} /></Field>
            <Field label="Planned fun money (£)"><input className="field num" defaultValue={(s.plannedFunMoney / 100).toString()} onChange={(e) => setS('plannedFunMoney', toPence(e.target.value || '0'))} /></Field>
            <Field label="Planned Master's (£)"><input className="field num" defaultValue={(s.plannedMastersFund / 100).toString()} onChange={(e) => setS('plannedMastersFund', toPence(e.target.value || '0'))} /></Field>
          </div>

          <PlanEditor which="plannedEssentials" title="Planned essentials" />
          <PlanEditor which="plannedSavings" title="Planned savings" />

          <div>
            <div className="text-xs text-dim uppercase tracking-wide mb-2">Backup & sync</div>
            <div className="flex flex-wrap gap-2">
              {fsSupported && <button className="btn" onClick={() => void connectFile()}>Connect finance.json</button>}
              <button className="btn btn-primary" onClick={exportNow}>Export</button>
              <label className="btn cursor-pointer">Import<input type="file" accept=".json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); }} /></label>
            </div>
            {!fsSupported && <p className="text-xs text-faint mt-1">On iOS use Export/Import and save into the OneDrive app via the share sheet.</p>}
          </div>

          <div className="flex gap-2 pt-2 border-t border-app">
            <button className="btn" onClick={() => { if (confirm('Replace all data with the seed figures?')) void reseed(); }}>Reset to seed</button>
            <button className="btn btn-danger" onClick={() => { if (confirm('Erase everything on this device? Export a backup first.')) void wipe(); }}>Clear all data</button>
          </div>
        </div>
      )}
      {conflict && <ConflictModal res={conflict} onClose={() => setConflict(null)} onTake={async () => { if (conflict.parsed) await applyImport(conflict.parsed); setConflict(null); }} />}
    </Card>
  );
}

function PlanEditor({ which, title }: { which: 'plannedEssentials' | 'plannedSavings'; title: string }) {
  const { data, updateSettings } = useStore();
  const lines = data!.settings[which];
  const save = (next: typeof lines) => void updateSettings({ [which]: next } as never);
  return (
    <div>
      <div className="text-xs text-dim uppercase tracking-wide mb-2">{title}</div>
      <div className="space-y-1.5">
        {lines.map((l, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <input className="field flex-1" value={l.label} onChange={(e) => save(lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input className="field num w-24 text-right" defaultValue={(l.amount / 100).toString()} onChange={(e) => save(lines.map((x, j) => (j === i ? { ...x, amount: toPence(e.target.value || '0') } : x)))} />
            <button className="text-faint px-1" onClick={() => save(lines.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button className="text-xs text-savings" onClick={() => save([...lines, { label: 'New', amount: 0 }])}>+ add line</button>
      </div>
    </div>
  );
}

function ConflictModal({ res, onClose, onTake }: { res: Awaited<ReturnType<ReturnType<typeof useStore.getState>['importText']>>; onClose: () => void; onTake: () => void }) {
  if (res.status === 'invalid') {
    return <Modal title="Import failed" onClose={onClose} footer={<button className="btn" onClick={onClose}>Close</button>}><ul className="text-sm text-essential list-disc pl-4">{res.errors?.slice(0, 6).map((e, i) => <li key={i}>{e}</li>)}</ul></Modal>;
  }
  const r = res.report!;
  return (
    <Modal title="⚠️ This would overwrite newer data" onClose={onClose} footer={<><button className="btn mr-auto" onClick={() => { useStore.getState().exportNow(); }}>Back up local first</button><button className="btn" onClick={onClose}>Keep local</button><button className="btn btn-danger" onClick={onTake}>Take incoming</button></>}>
      <p className="text-sm text-essential mb-3">{r.reason}</p>
      <div className="grid grid-cols-2 gap-3 text-sm num">
        <div className="card-2 p-3"><div className="font-medium">Local</div><div className="text-xs text-dim mt-1">rev {r.local.revision}</div><div className="text-xs text-dim">{r.local.lastModifiedISO.slice(0, 16).replace('T', ' ')}</div></div>
        <div className="card-2 p-3"><div className="font-medium">Incoming</div><div className="text-xs text-dim mt-1">rev {r.incoming.revision}</div><div className="text-xs text-dim">{r.incoming.lastModifiedISO.slice(0, 16).replace('T', ' ')}</div></div>
      </div>
    </Modal>
  );
}
