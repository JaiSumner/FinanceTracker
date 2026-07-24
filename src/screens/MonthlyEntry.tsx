import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Money, Pill, Derived } from '@/components/primitives';
import { Modal } from '@/components/Modal';
import { currentEntryMonth, monthTotals } from '@/lib/derive';
import { formatMonthKey } from '@/lib/format';
import { addMonths } from 'date-fns';
import { monthKey, parseMonthKey } from '@/lib/finance';
import type { AccountBalanceEntry, MoneyLine, MonthlySnapshot } from '@/types';
import { toPence } from '@/lib/finance/money';

export default function MonthlyEntry() {
  const data = useStore((s) => s.data)!;
  const today = new Date();
  const entryMonth = currentEntryMonth(data, today);
  const [editingMonth, setEditingMonth] = useState<string | null>(null);

  // Build a 15-month window ending at the entry month.
  const months = useMemo(() => {
    const list: string[] = [];
    const end = parseMonthKey(entryMonth);
    for (let i = 14; i >= 0; i--) list.push(monthKey(addMonths(end, -i)));
    return list;
  }, [entryMonth]);

  const snapByMonth = new Map(data.monthlySnapshots.map((s) => [s.month, s]));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Monthly entry</h1>
        <p className="text-sm text-dim">
          It's payday around now, so you should be entering{' '}
          <Derived explain="You're paid on the 24th and fill in the month that just finished — the month-behind rule. The app defaults to this month but you can enter any month, in any order.">
            <span className="text-current font-medium">{formatMonthKey(entryMonth)}</span>
          </Derived>. Green = complete, amber = partial, grey = missing.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {months.map((m) => {
          const snap = snapByMonth.get(m);
          const state = !snap ? 'missing' : snap.isComplete ? 'complete' : 'partial';
          const totals = snap ? monthTotals(snap) : null;
          const isEntry = m === entryMonth;
          return (
            <button key={m} onClick={() => setEditingMonth(m)} className="card p-3 text-left relative"
              style={{ borderColor: state === 'complete' ? '#2fb67c55' : state === 'partial' ? '#f5a52455' : 'var(--border)' }}>
              {isEntry && <span className="absolute top-2 right-2"><Pill tone="info">due</Pill></span>}
              <div className="text-sm font-medium">{formatMonthKey(m)}</div>
              <div className="mt-2">
                <StateBadge state={state} />
              </div>
              {totals ? (
                <div className="text-xs text-faint mt-2 num space-y-0.5">
                  <div className="flex justify-between"><span className="text-dim">saved</span><Money value={totals.savings} className="text-xs" /></div>
                  <div className="flex justify-between"><span className="text-dim">leftover</span><Money value={totals.leftover} colour className="text-xs" /></div>
                </div>
              ) : (
                <div className="text-2xl text-faint mt-2">+</div>
              )}
            </button>
          );
        })}
      </div>

      {editingMonth && <MonthEditor month={editingMonth} onClose={() => setEditingMonth(null)} />}
    </div>
  );
}

function StateBadge({ state }: { state: string }) {
  if (state === 'complete') return <Pill tone="good">complete</Pill>;
  if (state === 'partial') return <Pill tone="warn">partial</Pill>;
  return <Pill>missing</Pill>;
}

function MonthEditor({ month, onClose }: { month: string; onClose: () => void }) {
  const { data, upsert } = useStore();
  const existing = data!.monthlySnapshots.find((s) => s.month === month);
  const prevMonth = monthKey(addMonths(parseMonthKey(month), -1));
  const prev = data!.monthlySnapshots.find((s) => s.month === prevMonth);

  const [snap, setSnap] = useState<MonthlySnapshot>(() => existing ?? seedMonth(month, data!, prev));
  const totals = monthTotals(snap);

  function setLines(key: 'incomeLines' | 'mandatoryLines' | 'savingsLines' | 'freeLines', lines: MoneyLine[]) {
    setSnap((s) => ({ ...s, [key]: lines }));
  }
  function setBalance(accountId: string, balance: number) {
    setSnap((s) => {
      const next = s.accountBalances.filter((b) => b.accountId !== accountId);
      next.push({ accountId, balance });
      return { ...s, accountBalances: next };
    });
  }

  return (
    <Modal
      title={`${formatMonthKey(month)}`}
      onClose={onClose}
      wide
      footer={
        <>
          <div className="mr-auto text-sm">Leftover <Money value={totals.leftover} colour showSign /></div>
          <button className="btn" onClick={() => { void upsert('monthlySnapshots', { ...snap, isComplete: false, freeSpendTotal: totals.free }); onClose(); }}>Save partial</button>
          <button className="btn btn-primary" onClick={() => { void upsert('monthlySnapshots', { ...snap, isComplete: true, enteredOn: new Date().toISOString(), freeSpendTotal: totals.free }); onClose(); }}>Mark complete</button>
        </>
      }
    >
      <div className="space-y-4">
        <LeftoverBanner totals={totals} />
        <LineSection title="Income" colour="#2fb67c" lines={snap.incomeLines} prev={prev?.incomeLines} onChange={(l) => setLines('incomeLines', l)} />
        <LineSection title="Mandatory outgoings" colour="#e5484d" lines={snap.mandatoryLines} prev={prev?.mandatoryLines} onChange={(l) => setLines('mandatoryLines', l)} />
        <LineSection title="Savings" colour="#3b82f6" lines={snap.savingsLines} prev={prev?.savingsLines} onChange={(l) => setLines('savingsLines', l)} />
        <LineSection title="Free money" colour="#f5a524" lines={snap.freeLines} prev={prev?.freeLines} onChange={(l) => setLines('freeLines', l)} />

        <section className="card card-elev2 p-3">
          <h3 className="text-sm font-semibold mb-2">Balances (reconciliation anchor)</h3>
          <div className="space-y-1.5">
            {data!.accounts.filter((a) => !a.archived && a.type !== 'Property' && a.type !== 'Mortgage').map((a) => {
              const bal = snap.accountBalances.find((b) => b.accountId === a.id)?.balance;
              const prevBal = prev?.accountBalances.find((b) => b.accountId === a.id)?.balance;
              return (
                <div key={a.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate">{a.name}</span>
                  {prevBal !== undefined && <span className="text-faint num text-xs w-20 text-right">{(prevBal / 100).toFixed(0)}</span>}
                  <input className="field num w-28 text-right" inputMode="decimal" defaultValue={bal !== undefined ? (bal / 100).toString() : ''} placeholder="0.00"
                    onChange={(e) => setBalance(a.id, toPence(e.target.value || '0'))} />
                </div>
              );
            })}
          </div>
        </section>

        <section className="card card-elev2 p-3">
          <h3 className="text-sm font-semibold mb-2 text-pension">Pension</h3>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <label>Balance (£)<input className="field num mt-1" defaultValue={(snap.pensionBalance / 100).toString()} onChange={(e) => setSnap((s) => ({ ...s, pensionBalance: toPence(e.target.value || '0') }))} /></label>
            <label>Employee (£)<input className="field num mt-1" defaultValue={(snap.pensionContributionEmployee / 100).toString()} onChange={(e) => setSnap((s) => ({ ...s, pensionContributionEmployee: toPence(e.target.value || '0') }))} /></label>
            <label>Employer (£)<input className="field num mt-1" defaultValue={(snap.pensionContributionEmployer / 100).toString()} onChange={(e) => setSnap((s) => ({ ...s, pensionContributionEmployer: toPence(e.target.value || '0') }))} /></label>
          </div>
        </section>
      </div>
    </Modal>
  );
}

function LeftoverBanner({ totals }: { totals: ReturnType<typeof monthTotals> }) {
  const positive = totals.leftover >= 0;
  return (
    <div className="card card-elev2 p-3 flex items-center justify-between">
      <div className="text-sm">
        <span className="text-dim">Income − Mandatory − Savings − Free = </span>
        <Money value={totals.leftover} colour className="font-semibold" />
      </div>
      <span className="text-xs text-faint">{positive ? 'Allocate this before it evaporates.' : 'This gap was funded by credit/savings.'}</span>
    </div>
  );
}

function LineSection({ title, colour, lines, prev, onChange }: { title: string; colour: string; lines: MoneyLine[]; prev?: MoneyLine[]; onChange: (l: MoneyLine[]) => void }) {
  const total = lines.reduce((a, l) => a + l.amount, 0);
  return (
    <section className="card card-elev2 p-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold" style={{ color: colour }}>{title}</h3>
        <Money value={total} className="text-sm" />
      </div>
      <div className="space-y-1.5">
        {lines.map((l, i) => {
          const prevMatch = prev?.find((p) => p.label === l.label);
          const variance = prevMatch ? l.amount - prevMatch.amount : null;
          return (
            <div key={i} className="flex items-center gap-2 text-sm">
              <input className="field flex-1" value={l.label} onChange={(e) => onChange(lines.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
              {prevMatch && <span className="text-faint num text-xs w-16 text-right" title="last month">{(prevMatch.amount / 100).toFixed(0)}</span>}
              <input className="field num w-24 text-right" inputMode="decimal" defaultValue={(l.amount / 100).toString()} onChange={(e) => onChange(lines.map((x, j) => j === i ? { ...x, amount: toPence(e.target.value || '0') } : x))} />
              {variance !== null && variance !== 0 && <span className={`num text-xs w-14 text-right ${variance > 0 ? 'text-essential' : 'text-income'}`}>{variance > 0 ? '+' : '−'}{Math.abs(variance / 100).toFixed(0)}</span>}
              <button className="text-faint px-1" onClick={() => onChange(lines.filter((_, j) => j !== i))}>×</button>
            </div>
          );
        })}
        <button className="text-xs text-savings" onClick={() => onChange([...lines, { label: 'New line', amount: 0 }])}>+ add line</button>
      </div>
    </section>
  );
}

/** Pre-populate a new month from recurring templates + last month (§5.2). */
function seedMonth(month: string, data: ReturnType<typeof useStore.getState>['data'], prev?: MonthlySnapshot): MonthlySnapshot {
  const now = new Date().toISOString();
  const mandatory: MoneyLine[] = (data?.recurringTemplates ?? [])
    .filter((r) => r.bucket === 'Mandatory' && r.autoCreate)
    .map((r) => ({ label: r.name, category: r.category, amount: r.isVariableAmount ? r.estimatedAmount : r.amount }));
  const income: MoneyLine[] = prev?.incomeLines.map((l) => ({ ...l })) ?? [];
  const savings: MoneyLine[] = prev?.savingsLines.map((l) => ({ ...l })) ?? [];
  const free: MoneyLine[] = prev?.freeLines.map((l) => ({ ...l, amount: 0 })) ?? [];
  const balances: AccountBalanceEntry[] = prev?.accountBalances.map((b) => ({ ...b })) ?? [];
  return {
    id: crypto.randomUUID(), createdAt: now, updatedAt: now, month, enteredOn: null, isComplete: false,
    incomeLines: income, mandatoryLines: mandatory.length ? mandatory : prev?.mandatoryLines ?? [], savingsLines: savings, freeLines: free,
    freeSpendTotal: 0, accountBalances: balances, pensionBalance: prev?.pensionBalance ?? 0,
    pensionContributionEmployee: prev?.pensionContributionEmployee ?? 0, pensionContributionEmployer: prev?.pensionContributionEmployer ?? 0,
    propertyValuation: prev?.propertyValuation ?? null, mortgageBalance: prev?.mortgageBalance ?? null, notes: '',
  };
}
