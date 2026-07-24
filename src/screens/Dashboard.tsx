import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { Card, Delta, Derived, Money, Progress, Sparkline, Pill } from '@/components/primitives';
import {
  buildAlerts,
  changeAttribution,
  currentNetWorth,
  latestSnapshot,
  monthTotals,
  netWorthSeries,
  outstandingReimbursements,
  safeToSpendModel,
} from '@/lib/derive';
import { DEFAULT_NET_WORTH_FILTERS } from '@/lib/finance';
import { formatMoney, formatMonthKey } from '@/lib/format';
import { toPounds } from '@/lib/finance/money';

export default function Dashboard({ onQuickAdd }: { onQuickAdd: () => void }) {
  const data = useStore((s) => s.data)!;
  const numbersMode = data.settings.displayMode === 'numbers';
  const today = new Date();

  const sts = useMemo(() => safeToSpendModel(data, today), [data]);
  const nw = useMemo(() => currentNetWorth(data, DEFAULT_NET_WORTH_FILTERS), [data]);
  const series = useMemo(() => netWorthSeries(data, DEFAULT_NET_WORTH_FILTERS), [data]);
  const attribution = useMemo(() => changeAttribution(data), [data]);
  const alerts = useMemo(() => buildAlerts(data, today).slice(0, 4), [data]);
  const owed = useMemo(() => outstandingReimbursements(data), [data]);
  const snap = latestSnapshot(data);
  const totals = snap ? monthTotals(snap) : null;

  const prevNw = series.length >= 2 ? series[series.length - 2].value : nw.total;
  const nwDelta = nw.total - prevNw;

  return (
    <div className="space-y-4">
      {/* 1. Safe to spend — the hero */}
      <Card className="animate-in">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-dim flex items-center gap-2">
              Safe to spend
              <Derived explain="Current-account cleared balances, minus the Amex statement clearing on the 25th, minus card spend since the statement, minus mandatory bills still due before payday, minus planned savings, minus your emergency buffer.">
                <span />
              </Derived>
            </div>
            <div className={`num font-bold leading-none mt-1 ${sts.isNegative ? 'text-essential' : 'text-income'}`} style={{ fontSize: 'clamp(2.6rem,9vw,4.2rem)' }}>
              {formatMoney(sts.safeToSpend)}
            </div>
            {sts.isNegative && <p className="text-essential text-sm mt-1">You're over budget until payday — this is real, not hidden.</p>}
          </div>
          <div className="text-right">
            <div className="num text-2xl">{sts.daysUntilPayday}<span className="text-sm text-dim"> days</span></div>
            <div className="text-xs text-dim">until payday</div>
            <div className="num text-lg mt-2">{formatMoney(sts.perDayRemaining)}<span className="text-sm text-dim">/day</span></div>
          </div>
        </div>
        <div className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-1">
          {sts.lines.map((l) => (
            <div key={l.label} className="flex items-center justify-between text-sm py-0.5">
              <span className="text-dim">{l.label}</span>
              <Money value={l.amount} colour className="text-sm" showSign />
            </div>
          ))}
        </div>
      </Card>

      {/* 2. Net worth + attribution */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2" title="Net worth" right={<Link to="/net-worth" className="text-xs text-savings">details →</Link>}>
          <div className="flex items-end justify-between gap-4">
            <div>
              <Money value={nw.total} className="text-3xl" />
              <div className="mt-1"><Delta absolute={nwDelta} pct={prevNw ? (nwDelta / Math.abs(prevNw)) * 100 : 0} /> <span className="text-xs text-faint">vs last month</span></div>
            </div>
            {!numbersMode && <Sparkline values={series.map((s) => toPounds(s.value))} width={160} height={48} colour="#2fb67c" />}
          </div>
          {attribution && (
            <div className="mt-4 card card-elev2 p-3">
              <div className="text-xs text-dim mb-2 flex items-center gap-2">
                What moved it
                {attribution.marketDidTheWork && <Pill tone="warn">the market did the work</Pill>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                <AttrItem label="You saved" value={attribution.moneySaved} />
                <AttrItem label="Market" value={attribution.investmentGrowth} />
                <AttrItem label="Property" value={attribution.propertyAppreciation} />
                <AttrItem label="Debt repaid" value={attribution.debtRepaid} />
              </div>
            </div>
          )}
        </Card>

        <Card title="Owed to me" right={<Link to="/transactions" className="text-xs text-savings">reconcile →</Link>}>
          <Money value={owed} className="text-2xl text-discretionary" />
          <p className="text-xs text-faint mt-1">Outstanding reimbursements netted out of your spending.</p>
          <button className="btn btn-primary w-full mt-4" onClick={onQuickAdd}>Quick add transaction</button>
        </Card>
      </div>

      {/* 3. This month buckets */}
      {totals && (
        <Card title={`This month · ${snap ? formatMonthKey(snap.month) : ''}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <BucketCard label="Income" value={totals.income} colour="#2fb67c" />
            <BucketCard label="Mandatory" value={totals.mandatory} colour="#e5484d" of={totals.income} />
            <BucketCard label="Savings" value={totals.savings} colour="#3b82f6" of={totals.income} />
            <BucketCard label="Free spent" value={totals.free} colour="#f5a524" of={totals.income} />
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-dim">Leftover (income − mandatory − savings − free)</span>
            <Money value={totals.leftover} colour showSign />
          </div>
        </Card>
      )}

      {/* 4. Alerts */}
      {alerts.length > 0 && (
        <Card title="Alerts" right={<Link to="/alerts" className="text-xs text-savings">all →</Link>}>
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-start gap-3 text-sm">
                <AlertDot severity={a.severity} />
                <div className="flex-1">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-dim"> — {a.detail}</span>
                </div>
                {a.daysUntil !== null && <span className="num text-xs text-faint shrink-0">{a.daysUntil}d</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* 5. Account sparklines */}
      <Card title="Accounts">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.accounts.filter((a) => !a.archived && a.includeInNetWorth).slice(0, 9).map((acc) => {
            const vals = series.map((s) => {
              const snapForMonth = data.monthlySnapshots.find((m) => m.month === s.month);
              const b = snapForMonth?.accountBalances.find((x) => x.accountId === acc.id)?.balance;
              return b !== undefined ? toPounds(b) : toPounds(acc.openingBalance);
            });
            const current = data.monthlySnapshots.length ? vals[vals.length - 1] : toPounds(acc.openingBalance);
            return (
              <div key={acc.id} className="flex items-center justify-between gap-2 card card-elev2 p-3">
                <div className="min-w-0">
                  <div className="text-sm truncate flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: acc.colour }} />
                    {acc.name}
                  </div>
                  <div className="num text-lg">{formatMoney(Math.round(current * 100))}</div>
                </div>
                {!numbersMode && <Sparkline values={vals.length >= 2 ? vals : [current, current]} colour={acc.colour} />}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function AttrItem({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-xs text-dim">{label}</div>
      <Money value={value} colour showSign className="text-sm" />
    </div>
  );
}

function BucketCard({ label, value, colour, of }: { label: string; value: number; colour: string; of?: number }) {
  const pct = of && of > 0 ? (value / of) * 100 : 0;
  return (
    <div className="card card-elev2 p-3">
      <div className="text-xs text-dim">{label}</div>
      <div className="num text-xl mt-0.5" style={{ color: colour }}>{formatMoney(value)}</div>
      {of !== undefined && (
        <>
          <Progress pct={pct} colour={colour} className="mt-2" />
          <div className="text-[0.7rem] text-faint mt-1 num">{pct.toFixed(0)}% of income</div>
        </>
      )}
    </div>
  );
}

function AlertDot({ severity }: { severity: string }) {
  const c = severity === 'critical' ? '#e5484d' : severity === 'warning' ? '#f5a524' : severity === 'opportunity' ? '#2fb67c' : '#3b82f6';
  return <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: c }} />;
}
