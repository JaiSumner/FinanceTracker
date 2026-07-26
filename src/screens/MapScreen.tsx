import { type ReactNode, useMemo, useState } from 'react';
import { useStore } from '@/store';
import { Money, Toggle, VarianceChip } from '@/components/ui';
import { computeNetPay, rollingAverage, variance } from '@/lib/calc';
import {
  currentNetWorth,
  DEFAULT_FILTERS,
  latestMonth,
  monthActuals,
  netWorthSeries,
  sortedMonths,
} from '@/lib/derive';
import { fmt } from '@/lib/format';
import { sumPence } from '@/lib/money';
import type { Pence } from '@/types';

export default function MapScreen() {
  const data = useStore((s) => s.data)!;
  const s = data.settings;
  const numbers = s.displayMode === 'numbers';
  const [losePip, setLosePip] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const np = useMemo(() => computeNetPay(s.grossAnnualSalary, s.pensionEmployeePct, s.pensionEmployerPct), [s]);
  const latest = latestMonth(data);

  const pip = latest?.income.find((l) => /pip/i.test(l.label))?.amount ?? 0;
  const includePip = !losePip;
  const totalIncome = np.netMonthly + (includePip ? pip : 0);

  const plannedEss = sumPence(s.plannedEssentials.map((l) => l.amount));
  const plannedSav = sumPence(s.plannedSavings.map((l) => l.amount));
  const leftOver = totalIncome - plannedEss - s.plannedMastersFund;
  const funBudget = leftOver - plannedSav;

  // Actuals for plan-vs-actual (the whole point).
  const a = latest ? monthActuals(latest, includePip) : null;
  const vEss = variance(plannedEss, a?.essentials ?? plannedEss);
  const vSav = variance(plannedSav, a?.savings ?? plannedSav);
  const vFun = variance(s.plannedFunMoney, a?.fun ?? s.plannedFunMoney);

  const last3 = sortedMonths(data).slice(-3).map((m) => monthActuals(m, includePip));
  const rollingFun = rollingAverage(last3.map((x) => x.fun));

  const nw = currentNetWorth(data, DEFAULT_FILTERS);
  const series = netWorthSeries(data, DEFAULT_FILTERS);
  const nwDelta = series.length >= 2 ? series[series.length - 1].value - series[series.length - 2].value : 0;

  const offTrack = a && a.fun > s.plannedFunMoney;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">The Map</h1>
        <Toggle on={losePip} onChange={setLosePip} label={<span className="text-sm text-dim">What if I lose PIP?</span>} />
      </div>
      {losePip && <p className="text-sm text-fun -mt-2">Without your £{(pip / 100).toFixed(0)} PIP, this is what the budget would have to become.</p>}

      {numbers ? (
        <NumbersMap rows={[
          ['Gross pay', np.grossMonthly, undefined],
          ['Pension (you)', -np.pensionEmployeeMonthly, undefined],
          ['Tax + NI', -np.taxNiMonthly, undefined],
          ['Net salary', np.netMonthly, undefined],
          [includePip ? 'PIP' : 'PIP (removed)', includePip ? pip : 0, undefined],
          ['Total income', totalIncome, undefined],
          ['Essentials', -plannedEss, vEss],
          ["Master's fund", -s.plannedMastersFund, undefined],
          ['Left over', leftOver, undefined],
          ['Savings', -plannedSav, vSav],
          ['Fun money', funBudget, vFun],
        ]} />
      ) : (
        <div className="flex flex-col items-center">
          <FlowBox label="Gross pay" value={np.grossMonthly} tone="income" wide />
          <Line />
          <div className="grid grid-cols-2 gap-3 w-full max-w-md">
            <FlowBox label="Pension (you)" value={-np.pensionEmployeeMonthly} tone="pension" small sub={`+ ${fmt(np.pensionEmployerMonthly)} employer = ${fmt(np.pensionTotalMonthly)}/mo in`} />
            <FlowBox label="Tax + NI" value={-np.taxNiMonthly} tone="essential" small />
          </div>
          <Line />
          <FlowBox label="Net salary" value={np.netMonthly} tone="income" wide />
          {includePip && pip > 0 && <><Plus /><FlowBox label="PIP" value={pip} tone="income" small /></>}
          <Line />
          <FlowBox label="Total income" value={totalIncome} tone="income" wide big />
          <Line />

          <FlowBox label="Essentials" value={-plannedEss} tone="essential" wide chip={<VarianceChip v={vEss} />} actual={a?.essentials} onClick={() => setExpanded(expanded === 'ess' ? null : 'ess')} expanded={expanded === 'ess'}>
            {s.plannedEssentials.map((l) => {
              const act = latest?.essentials.find((x) => x.label === l.label)?.amount;
              return <ExpandRow key={l.label} label={l.label} plan={l.amount} actual={act} />;
            })}
          </FlowBox>
          <Line />
          <FlowBox label="Master's fund" value={-s.plannedMastersFund} tone="savings" wide actual={a?.masters} chip={a ? <VarianceChip v={variance(s.plannedMastersFund, a.masters)} /> : undefined} />
          <Line />
          <FlowBox label="Left over" value={leftOver} tone={leftOver < 0 ? 'essential' : 'income'} wide big />
          <Line />
          <FlowBox label="Savings" value={-plannedSav} tone="savings" wide chip={<VarianceChip v={vSav} />} actual={a?.savings} onClick={() => setExpanded(expanded === 'sav' ? null : 'sav')} expanded={expanded === 'sav'}>
            {s.plannedSavings.map((l) => {
              const act = latest?.savings.find((x) => x.label === l.label)?.amount;
              return <ExpandRow key={l.label} label={l.label} plan={l.amount} actual={act} />;
            })}
          </FlowBox>
          <Line />
          <FlowBox label="Fun money" value={funBudget} tone="fun" wide big chip={<VarianceChip v={vFun} />} actual={a?.fun} />
        </div>
      )}

      {offTrack && a && (
        <div className="card-2 p-3 text-sm" style={{ borderColor: 'rgba(229,72,77,0.4)' }}>
          <p>You planned <Money value={s.plannedFunMoney} className="text-sm" /> fun money. You've entered <Money value={a.fun} className="text-sm text-essential" />. That <Money value={a.fun - s.plannedFunMoney} className="text-sm" /> came from somewhere — check your savings and Amex.</p>
          <p className="text-xs text-faint mt-1">3-month average fun money: {fmt(rollingFun)} vs {fmt(s.plannedFunMoney)} planned.</p>
        </div>
      )}

      <div className="card p-4 flex items-center justify-between">
        <div>
          <div className="text-xs text-dim uppercase tracking-wide">Net worth</div>
          <Money value={nw} className="text-2xl" />
        </div>
        <div className="text-right">
          <Money value={nwDelta} colour sign className="text-lg" />
          <div className="text-xs text-faint">this month</div>
        </div>
      </div>
    </div>
  );
}

type Tone = 'income' | 'essential' | 'savings' | 'pension' | 'fun';
const toneColour: Record<Tone, string> = { income: '#2fb67c', essential: '#e5484d', savings: '#3b82f6', pension: '#8b5cf6', fun: '#f5a524' };

function FlowBox({ label, value, tone, wide, small, big, sub, chip, actual, onClick, expanded, children }: {
  label: string; value: Pence; tone: Tone; wide?: boolean; small?: boolean; big?: boolean; sub?: string; chip?: ReactNode; actual?: Pence; onClick?: () => void; expanded?: boolean; children?: ReactNode;
}) {
  const clickable = !!onClick;
  return (
    <div className={`flow-box p-3 ${wide ? 'w-full max-w-md' : ''} ${clickable ? 'cursor-pointer' : ''}`} style={{ borderColor: `${toneColour[tone]}55` }} onClick={onClick}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-dim flex items-center gap-1">{label}{clickable && <span className="text-faint text-xs">{expanded ? '▾' : '▸'}</span>}</span>
        <span className={`num ${big ? 'text-2xl' : small ? 'text-base' : 'text-lg'}`} style={{ color: toneColour[tone] }}>{fmt(value)}</span>
      </div>
      {(chip || actual !== undefined) && (
        <div className="flex items-center justify-between mt-1 text-xs">
          <span className="text-faint">{actual !== undefined ? <>actual <span className="num text-dim">{fmt(actual)}</span></> : ''}</span>
          {chip}
        </div>
      )}
      {sub && <div className="text-xs text-pension mt-1">{sub}</div>}
      {expanded && children && <div className="mt-2 pt-2 border-t border-app space-y-1">{children}</div>}
    </div>
  );
}

function ExpandRow({ label, plan, actual }: { label: string; plan: Pence; actual?: Pence }) {
  const v = actual !== undefined ? variance(plan, actual) : null;
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-dim truncate">{label}</span>
      <span className="flex items-center gap-2">
        <span className="num text-faint">{fmt(plan)}</span>
        {actual !== undefined && <span className={`num ${v!.over ? 'text-essential' : 'text-income'}`}>{fmt(actual)}</span>}
      </span>
    </div>
  );
}

function Line() { return <div className="flow-line" style={{ height: 20 }} />; }
function Plus() { return <div className="text-dim text-sm py-1">+</div>; }

function NumbersMap({ rows }: { rows: [string, Pence, ReturnType<typeof variance> | undefined][] }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm num">
        <thead><tr className="text-faint text-xs text-left"><th className="p-3">Flow</th><th className="p-3 text-right">Amount</th><th className="p-3 text-right">Actual</th></tr></thead>
        <tbody className="divide-app">
          {rows.map(([label, value, v]) => (
            <tr key={label}>
              <td className="px-3 py-2 text-dim">{label}</td>
              <td className="px-3 py-2 text-right"><Money value={value} colour /></td>
              <td className="px-3 py-2 text-right">{v ? <Money value={v.actual} /> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
