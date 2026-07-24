import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Card, Money, Progress, Pill, Derived, EmptyState } from '@/components/primitives';
import { Modal } from '@/components/Modal';
import { currentBalances } from '@/lib/derive';
import { formatDate, formatMoney } from '@/lib/format';
import { sinkingFund, totalSinkingCommitment, type Pence } from '@/lib/finance';
import { parseISO } from 'date-fns';
import type { Account, AccountType, Pot } from '@/types';
import { toPence } from '@/lib/finance/money';

const TYPE_ORDER: AccountType[] = ['Current', 'Savings', 'CashISA', 'StocksISA', 'LISA', 'GIA', 'Crypto', 'Pension', 'Property', 'CreditCard', 'Mortgage', 'Pot', 'Cash', 'Other'];

export default function Accounts() {
  const data = useStore((s) => s.data)!;
  const balances = useMemo(() => currentBalances(data), [data]);
  const [editing, setEditing] = useState<Account | null>(null);
  const [addingPot, setAddingPot] = useState(false);

  const grouped = useMemo(() => {
    const g = new Map<AccountType, Account[]>();
    for (const a of data.accounts) {
      if (a.archived) continue;
      const list = g.get(a.type) ?? [];
      list.push(a);
      g.set(a.type, list);
    }
    return g;
  }, [data]);

  const sinkingPots = data.pots.filter((p) => p.purpose === 'SinkingFund');
  const today = new Date();
  const sinkingResults = sinkingPots.map((p) => ({
    pot: p,
    result: sinkingFund({
      targetAmount: p.targetAmount ?? 0,
      targetDate: p.targetDate ? parseISO(p.targetDate) : today,
      currentBalance: p.currentBalance,
      today,
      startDate: parseISO(p.createdAt),
    }),
  }));
  const combinedSinking = totalSinkingCommitment(sinkingResults.map((s) => s.result));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Accounts &amp; Pots</h1>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setAddingPot(true)}>+ Pot</button>
          <button className="btn btn-primary" onClick={() => setEditing(newAccount())}>+ Account</button>
        </div>
      </div>

      {/* Sinking funds */}
      {sinkingResults.length > 0 && (
        <Card title="Sinking funds" right={<span className="text-xs text-dim">combined <Money value={combinedSinking} className="text-xs" />/mo</span>}>
          <div className="space-y-3">
            {sinkingResults.map(({ pot, result }) => (
              <div key={pot.id}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{pot.name}</span>
                  <span className="text-dim">
                    <Money value={pot.currentBalance} className="text-sm" /> / <Money value={pot.targetAmount ?? 0} className="text-sm" />
                    {!result.onTrack && <Pill tone="warn">behind {formatMoney(result.behindBy)}</Pill>}
                    {result.onTrack && <Pill tone="good">on track</Pill>}
                  </span>
                </div>
                <Progress pct={result.pctFunded} colour={pot.colour ?? '#2fb67c'} className="mt-1" />
                <div className="text-xs text-faint mt-1">
                  Needs <Money value={result.requiredMonthly} className="text-xs" />/mo · {result.monthsRemaining} months left
                  {pot.targetDate && ` · by ${formatDate(pot.targetDate)}`}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {TYPE_ORDER.filter((t) => grouped.has(t)).map((type) => (
        <Card key={type} title={type}>
          <div className="divide-border">
            {grouped.get(type)!.map((acc) => {
              const bal = balances.get(acc.id) ?? acc.openingBalance;
              const pots = data.pots.filter((p) => p.accountId === acc.id);
              const drift = computeDrift(data, acc, bal);
              return (
                <div key={acc.id} className="py-3 first:pt-0">
                  <button className="w-full flex items-center justify-between gap-3 text-left" onClick={() => setEditing(acc)}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: acc.colour }} />
                        <span className="font-medium truncate">{acc.name}</span>
                        {acc.isTaxWrapped && <Pill tone="info">tax-free</Pill>}
                      </div>
                      <div className="text-xs text-faint mt-0.5">
                        {acc.institution}
                        {acc.interestRatePct > 0 && ` · ${acc.interestRatePct}% ${acc.interestType}`}
                        {acc.rateExpiryDate && ` · expires ${formatDate(acc.rateExpiryDate)}`}
                      </div>
                    </div>
                    <Money value={bal} colour={acc.isLiability} className="text-lg shrink-0" />
                  </button>
                  {drift !== null && drift !== 0 && (
                    <div className="text-xs text-discretionary mt-1 flex items-center gap-1">
                      <Derived explain="Difference between the balance you typed and what your recorded transactions imply. Find the missing transaction — it is not auto-corrected.">
                        <span>drift {formatMoney(drift, { showSign: true })}</span>
                      </Derived>
                    </div>
                  )}
                  {pots.length > 0 && (
                    <div className="mt-2 ml-4 space-y-2">
                      {pots.map((pot) => (
                        <div key={pot.id} className="text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-dim">↳ {pot.name}</span>
                            <span><Money value={pot.currentBalance} className="text-sm" />{pot.targetAmount ? <span className="text-faint"> / {formatMoney(pot.targetAmount)}</span> : null}</span>
                          </div>
                          {pot.targetAmount && <Progress pct={(pot.currentBalance / pot.targetAmount) * 100} colour={pot.colour ?? '#3b82f6'} className="mt-1" />}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ))}

      {data.accounts.filter((a) => !a.archived).length === 0 && <EmptyState title="No accounts yet" hint="Add your first account to begin." />}

      {editing && <AccountEditor account={editing} onClose={() => setEditing(null)} />}
      {addingPot && <PotEditor onClose={() => setAddingPot(false)} />}
    </div>
  );
}

/** Drift: entered balance vs opening + net of this account's transactions. */
function computeDrift(data: ReturnType<typeof useStore.getState>['data'], acc: Account, enteredBalance: Pence): Pence | null {
  if (!data) return null;
  const relevant = data.transactions.filter((t) => t.fromAccountId === acc.id || t.toAccountId === acc.id);
  if (relevant.length === 0) return null;
  let computed = acc.openingBalance;
  for (const t of relevant) {
    if (t.toAccountId === acc.id) computed += Math.abs(t.amount);
    if (t.fromAccountId === acc.id) computed -= Math.abs(t.amount);
  }
  return enteredBalance - computed;
}

function newAccount(): Account {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), createdAt: now, updatedAt: now, name: '', institution: '', type: 'Savings',
    isAsset: true, isLiability: false, openingBalance: 0, interestRatePct: 0, interestType: 'None',
    rateExpiryDate: null, rateAfterExpiryPct: null, compoundingFrequency: 'Monthly', isTaxWrapped: false,
    includeInNetWorth: true, includeInLiquidNetWorth: true, parentAccountId: null, notes: '', colour: '#3b82f6', archived: false,
  };
}

function AccountEditor({ account, onClose }: { account: Account; onClose: () => void }) {
  const { upsert, remove } = useStore();
  const [a, setA] = useState<Account>(account);
  const isNew = !useStore.getState().data!.accounts.some((x) => x.id === account.id);
  const set = <K extends keyof Account>(k: K, v: Account[K]) => setA((prev) => ({ ...prev, [k]: v }));

  return (
    <Modal
      title={isNew ? 'Add account' : 'Edit account'}
      onClose={onClose}
      footer={
        <>
          {!isNew && <button className="btn btn-danger mr-auto" onClick={() => { void remove('accounts', a.id); onClose(); }}>Delete</button>}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => { void upsert('accounts', { ...a, isLiability: a.type === 'CreditCard' || a.type === 'Mortgage', isAsset: !(a.type === 'CreditCard' || a.type === 'Mortgage') }); onClose(); }}>Save</button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name"><input className="field" value={a.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Institution"><input className="field" value={a.institution} onChange={(e) => set('institution', e.target.value)} /></Field>
          <Field label="Type">
            <select className="field" value={a.type} onChange={(e) => set('type', e.target.value as AccountType)}>
              {TYPE_ORDER.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Balance (£)"><input className="field num" inputMode="decimal" defaultValue={(a.openingBalance / 100).toString()} onChange={(e) => set('openingBalance', toPence(e.target.value || '0'))} /></Field>
          <Field label="Interest rate (AER %)"><input className="field num" inputMode="decimal" defaultValue={a.interestRatePct.toString()} onChange={(e) => set('interestRatePct', Number(e.target.value) || 0)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rate expiry"><input type="date" className="field" value={a.rateExpiryDate ?? ''} onChange={(e) => set('rateExpiryDate', e.target.value || null)} /></Field>
          <Field label="Revert rate (%)"><input className="field num" inputMode="decimal" defaultValue={(a.rateAfterExpiryPct ?? '').toString()} onChange={(e) => set('rateAfterExpiryPct', e.target.value ? Number(e.target.value) : null)} /></Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={a.isTaxWrapped} onChange={(e) => set('isTaxWrapped', e.target.checked)} /> Tax-wrapped</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={a.includeInNetWorth} onChange={(e) => set('includeInNetWorth', e.target.checked)} /> In net worth</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={a.includeInLiquidNetWorth} onChange={(e) => set('includeInLiquidNetWorth', e.target.checked)} /> Liquid</label>
        </div>
        <Field label="Colour"><input type="color" className="field h-10" value={a.colour} onChange={(e) => set('colour', e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function PotEditor({ onClose }: { onClose: () => void }) {
  const { data, upsert } = useStore();
  const now = new Date().toISOString();
  const [p, setP] = useState<Pot>({ id: crypto.randomUUID(), createdAt: now, updatedAt: now, accountId: data!.accounts[0]?.id ?? '', name: '', purpose: 'SinkingFund', targetAmount: 0, targetDate: null, monthlyContribution: 0, currentBalance: 0, colour: '#3b82f6' });
  const set = <K extends keyof Pot>(k: K, v: Pot[K]) => setP((prev) => ({ ...prev, [k]: v }));
  return (
    <Modal title="Add pot" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => { void upsert('pots', p); onClose(); }}>Save</button></>}>
      <div className="space-y-3">
        <Field label="Name"><input className="field" value={p.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Parent account">
            <select className="field" value={p.accountId} onChange={(e) => set('accountId', e.target.value)}>
              {data!.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Purpose">
            <select className="field" value={p.purpose} onChange={(e) => set('purpose', e.target.value as Pot['purpose'])}>
              {['Emergency', 'SinkingFund', 'Goal', 'General'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Current (£)"><input className="field num" inputMode="decimal" onChange={(e) => set('currentBalance', toPence(e.target.value || '0'))} /></Field>
          <Field label="Target (£)"><input className="field num" inputMode="decimal" onChange={(e) => set('targetAmount', toPence(e.target.value || '0'))} /></Field>
          <Field label="Monthly (£)"><input className="field num" inputMode="decimal" onChange={(e) => set('monthlyContribution', toPence(e.target.value || '0'))} /></Field>
        </div>
        <Field label="Target date"><input type="date" className="field" onChange={(e) => set('targetDate', e.target.value || null)} /></Field>
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="text-xs text-dim">{label}</span><div className="mt-1">{children}</div></label>;
}
