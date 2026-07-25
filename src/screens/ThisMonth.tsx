import { useMemo, useState } from 'react';
import { useStore } from '@/store';
import { Card, Field, Money } from '@/components/ui';
import { monthActuals, sortedMonths } from '@/lib/derive';
import { defaultEntryMonth, formatMonth, formatMonthShort, recentMonths } from '@/lib/dates';
import { toPence } from '@/lib/money';
import type { LineItem, MonthEntry } from '@/types';

export default function ThisMonth() {
  const { data, upsertMonth } = useStore();
  const today = new Date();
  const monthsWindow = useMemo(() => recentMonths(today, 14), []);
  const byMonth = new Map(data!.months.map((m) => [m.month, m]));
  const [selected, setSelected] = useState(defaultEntryMonth(today));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">This Month</h1>
        <p className="text-sm text-dim">Fill in the month that just finished — you're prompted for <span className="text-current font-medium">{formatMonth(defaultEntryMonth(today))}</span>. Pick any month; gaps are fine.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {monthsWindow.map((m) => {
          const entry = byMonth.get(m);
          const isSel = m === selected;
          return (
            <button key={m} onClick={() => setSelected(m)} className="shrink-0 card-2 px-3 py-2 text-left" style={isSel ? { borderColor: 'var(--accent)' } : {}}>
              <div className="text-xs num text-dim">{formatMonthShort(m)}</div>
              <div className="text-sm mt-0.5">{entry?.isComplete ? <span className="text-income">● complete</span> : entry ? <span className="text-fun">● partial</span> : <span className="text-faint">+ add</span>}</div>
            </button>
          );
        })}
      </div>

      <MonthForm key={selected} month={selected} existing={byMonth.get(selected)} onSave={upsertMonth} />
    </div>
  );
}

function MonthForm({ month, existing, onSave }: { month: string; existing?: MonthEntry; onSave: (m: MonthEntry) => void }) {
  const { data } = useStore();
  const s = data!.settings;
  const prev = useMemo(() => {
    const sorted = sortedMonths(data!).filter((m) => m.month < month);
    return sorted[sorted.length - 1];
  }, [data, month]);

  const [draft, setDraft] = useState<MonthEntry>(() => existing ?? seedFromPrev(month, data!, prev));
  const actuals = monthActuals(draft);

  const setLines = (key: 'income' | 'essentials' | 'savings', lines: LineItem[]) => setDraft((d) => ({ ...d, [key]: lines }));
  const setBalance = (accountId: string, balance: number) => setDraft((d) => ({ ...d, accountBalances: [...d.accountBalances.filter((b) => b.accountId !== accountId), { accountId, balance }] }));

  return (
    <div className="space-y-3">
      <LineSection title="Income" colour="#2fb67c" lines={draft.income} prev={prev?.income} onChange={(l) => setLines('income', l)} />
      <LineSection title="Essentials" colour="#e5484d" lines={draft.essentials} prev={prev?.essentials} onChange={(l) => setLines('essentials', l)} />
      <LineSection title="Savings (into your pots)" colour="#3b82f6" lines={draft.savings} prev={prev?.savings} onChange={(l) => setLines('savings', l)} />

      <Card>
        <div className="flex items-center justify-between mb-2"><h3 className="text-xs font-semibold text-fun uppercase tracking-wide">Fun money</h3></div>
        <Field label="Everything else this month (one number)">
          <input className="field num" inputMode="decimal" defaultValue={draft.funMoneyTotal ? (draft.funMoneyTotal / 100).toString() : ''} placeholder="0.00" onChange={(e) => setDraft((d) => ({ ...d, funMoneyTotal: toPence(e.target.value || '0') }))} />
        </Field>
        <div className="mt-2"><Field label="Note (optional)"><input className="field" defaultValue={draft.funMoneyNote ?? ''} onChange={(e) => setDraft((d) => ({ ...d, funMoneyNote: e.target.value }))} /></Field></div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-2"><h3 className="text-xs font-semibold text-dim uppercase tracking-wide">Master's fund</h3></div>
        <Field label="Into the sinking fund this month">
          <input className="field num" inputMode="decimal" defaultValue={draft.mastersFund ? (draft.mastersFund / 100).toString() : (s.plannedMastersFund / 100).toString()} onChange={(e) => setDraft((d) => ({ ...d, mastersFund: toPence(e.target.value || '0') }))} />
        </Field>
      </Card>

      <Card title="Balances (closing balance of each account)">
        <div className="space-y-1.5">
          {data!.accounts.filter((a) => !a.archived).map((a) => {
            const bal = draft.accountBalances.find((b) => b.accountId === a.id)?.balance;
            const prevBal = prev?.accountBalances.find((b) => b.accountId === a.id)?.balance;
            return (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: a.colour }} />{a.name}</span>
                {prevBal !== undefined && <span className="num text-xs text-faint w-16 text-right">{(prevBal / 100).toFixed(0)}</span>}
                <input className="field num w-28 text-right" inputMode="decimal" defaultValue={bal !== undefined ? (bal / 100).toString() : ''} placeholder="0.00" onChange={(e) => setBalance(a.id, toPence(e.target.value || '0'))} />
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Pension">
        <Field label="New pension balance"><input className="field num" inputMode="decimal" defaultValue={draft.pensionBalance ? (draft.pensionBalance / 100).toString() : ''} onChange={(e) => setDraft((d) => ({ ...d, pensionBalance: toPence(e.target.value || '0') }))} /></Field>
      </Card>

      <div className="card-2 p-3 flex items-center justify-between">
        <div className="text-sm">
          <span className="text-dim">Left over (income − essentials − master's − savings − fun): </span>
          <Money value={actuals.unaccounted} colour className="font-semibold" />
        </div>
        <span className="text-xs text-faint">{actuals.unaccounted > 0 ? 'Where did it go? Add to savings.' : actuals.unaccounted < 0 ? 'What covered this? Amex / savings.' : 'All accounted for.'}</span>
      </div>

      <div className="flex gap-2 justify-end sticky bottom-16 py-1">
        <button className="btn" onClick={() => onSave({ ...draft, isComplete: false })}>Save draft</button>
        <button className="btn btn-primary" onClick={() => onSave({ ...draft, isComplete: true })}>Mark complete</button>
      </div>
    </div>
  );
}

function LineSection({ title, colour, lines, prev, onChange }: { title: string; colour: string; lines: LineItem[]; prev?: LineItem[]; onChange: (l: LineItem[]) => void }) {
  const total = lines.reduce((a, l) => a + l.amount, 0);
  return (
    <Card>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: colour }}>{title}</h3>
        <Money value={total} className="text-sm" />
      </div>
      <div className="space-y-1.5">
        {lines.map((l, i) => {
          const prevMatch = prev?.find((p) => p.label === l.label);
          return (
            <div key={i} className="flex items-center gap-2 text-sm">
              <input className="field flex-1" value={l.label} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              {prevMatch && <span className="num text-xs text-faint w-14 text-right" title="last month">{(prevMatch.amount / 100).toFixed(0)}</span>}
              <input className="field num w-24 text-right" inputMode="decimal" defaultValue={(l.amount / 100).toString()} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, amount: toPence(e.target.value || '0') } : x)))} />
              <button className="text-faint px-1" aria-label="Remove line" onClick={() => onChange(lines.filter((_, j) => j !== i))}>×</button>
            </div>
          );
        })}
        <button className="text-xs text-savings" onClick={() => onChange([...lines, { label: 'New line', amount: 0 }])}>+ add line</button>
      </div>
    </Card>
  );
}

/** Pre-fill a fresh month from last month + the plan, so entry is confirming not typing. */
function seedFromPrev(month: string, data: ReturnType<typeof useStore.getState>['data'], prev?: MonthEntry): MonthEntry {
  const s = data!.settings;
  return {
    month,
    isComplete: false,
    income: prev?.income.map((l) => ({ ...l })) ?? [{ label: 'Net salary', amount: 0 }, { label: 'PIP', amount: 0 }],
    essentials: prev?.essentials.map((l) => ({ ...l })) ?? s.plannedEssentials.map((l) => ({ ...l })),
    savings: prev?.savings.map((l) => ({ ...l })) ?? s.plannedSavings.map((l) => ({ ...l })),
    mastersFund: prev?.mastersFund ?? s.plannedMastersFund,
    funMoneyTotal: 0,
    funMoneyNote: '',
    accountBalances: prev?.accountBalances.map((b) => ({ ...b })) ?? data!.accounts.map((a) => ({ accountId: a.id, balance: a.balance })),
    pensionBalance: prev?.pensionBalance ?? 0,
    notes: '',
  };
}
