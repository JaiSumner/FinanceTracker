import { useMemo, useState } from 'react';
import { AreaChart, Area, ComposedChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from 'recharts';
import { useStore } from '@/store/useStore';
import { Card, Money, StatTile, Derived } from '@/components/primitives';
import { currentBalances } from '@/lib/derive';
import {
  crossoverMonth,
  horizonPresets,
  projectScenarios,
  realValue,
} from '@/lib/finance';
import { formatMoney } from '@/lib/format';
import { toPence, toPounds } from '@/lib/finance/money';
import { differenceInCalendarMonths, differenceInCalendarYears, parseISO } from 'date-fns';

export default function Projections() {
  const data = useStore((s) => s.data)!;
  const numbersMode = data.settings.displayMode === 'numbers';
  const balances = useMemo(() => currentBalances(data), [data]);
  const age = differenceInCalendarYears(new Date(), parseISO(data.settings.dateOfBirth));

  const investable = data.accounts.filter((a) => !a.archived && ['Savings', 'CashISA', 'StocksISA', 'LISA', 'GIA', 'Crypto', 'Pension'].includes(a.type));
  const [accountId, setAccountId] = useState(investable[0]?.id ?? '');
  const account = investable.find((a) => a.id === accountId);
  const [monthlyStr, setMonthlyStr] = useState('300');
  const [months, setMonths] = useState(120);

  const presets = horizonPresets({ currentAge: age, fireAge: data.settings.targetFireAge, pensionAccessAge: data.settings.pensionAccessAge });
  const principal = account ? (balances.get(account.id) ?? account.openingBalance) : 0;
  const monthly = toPence(monthlyStr || '0');

  // Rate step for a boosted saver reverting on a known date (§5.5).
  const rateStep = account?.rateExpiryDate && account.rateAfterExpiryPct !== null
    ? { afterMonth: Math.max(1, monthsUntil(account.rateExpiryDate)), newAnnualRatePct: account.rateAfterExpiryPct }
    : undefined;

  const expectedRate = account && account.interestRatePct > 0 ? account.interestRatePct : data.settings.assumedInflationPct + 4.2;
  const scenarios = useMemo(() => projectScenarios(
    { principal, monthlyContribution: monthly, months, rateStep },
    account && account.interestType !== 'None' && account.type !== 'StocksISA' && account.type !== 'GIA' && account.type !== 'Crypto' && account.type !== 'Pension'
      ? [ // cash-like: use account AER for all three, small spread
          { key: 'pessimistic', ratePct: Math.max(0, expectedRate - 1) },
          { key: 'expected', ratePct: expectedRate },
          { key: 'optimistic', ratePct: expectedRate + 0.5 },
        ]
      : [
          { key: 'pessimistic', ratePct: 3 },
          { key: 'expected', ratePct: 7 },
          { key: 'optimistic', ratePct: 10 },
        ],
    data.settings.assumedInflationPct,
  ), [principal, monthly, months, rateStep, expectedRate, account, data.settings.assumedInflationPct]);

  const expected = scenarios[1];
  const years = months / 12;

  const bandData = expected.points.map((_, i) => ({
    month: i,
    pess: toPounds(scenarios[0].points[i].balance),
    exp: toPounds(scenarios[1].points[i].balance),
    opt: toPounds(scenarios[2].points[i].balance),
  }));

  const growthData = expected.points.filter((_, i) => i % Math.ceil(months / 60 || 1) === 0).map((p) => ({
    month: p.month,
    contributed: toPounds(p.contributed),
    growth: toPounds(p.growth),
  }));
  const crossover = crossoverMonth(expected.points);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Projections</h1>

      <Card>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="block"><span className="text-xs text-dim">Account</span>
            <select className="field mt-1" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {investable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="block"><span className="text-xs text-dim">Monthly contribution (£)</span>
            <input className="field num mt-1" inputMode="decimal" value={monthlyStr} onChange={(e) => setMonthlyStr(e.target.value)} />
            <input type="range" min={0} max={2000} step={25} value={Number(monthlyStr) || 0} onChange={(e) => setMonthlyStr(e.target.value)} className="w-full mt-2" />
          </label>
          <div><span className="text-xs text-dim">Starting balance</span><div className="num text-xl mt-1">{formatMoney(principal)}</div>
            {rateStep && <div className="text-xs text-discretionary mt-1">Rate steps to {account?.rateAfterExpiryPct}% at month {rateStep.afterMonth}</div>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {presets.map((p) => (
            <button key={p.label} onClick={() => setMonths(p.months)} className="tag" style={months === p.months ? { background: 'var(--accent)', color: '#04120c', borderColor: 'var(--accent)' } : {}}>{p.label}</button>
          ))}
          <input className="field num w-28 py-1" placeholder="custom months" onChange={(e) => e.target.value && setMonths(Number(e.target.value))} />
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label={`Expected in ${years % 1 === 0 ? years : years.toFixed(1)}y`} accent="#2fb67c"><Money value={expected.finalNominal} /></StatTile>
        <StatTile label="In today's money" sub={<Derived explain="Nominal future value deflated by your inflation assumption: real = nominal ÷ (1+inflation)^years.">real</Derived>}><Money value={expected.finalReal} /></StatTile>
        <StatTile label="Pessimistic (3%)"><Money value={scenarios[0].finalNominal} /></StatTile>
        <StatTile label="Optimistic (10%)"><Money value={scenarios[2].finalNominal} /></StatTile>
      </div>

      {!numbersMode && (
        <Card title="Scenario band (pessimistic · expected · optimistic)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={bandData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(m) => `${Math.round(m / 12)}y`} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={44} />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100))} contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="opt" stroke="none" fill="#2fb67c" fillOpacity={0.12} />
                <Area type="monotone" dataKey="pess" stroke="none" fill="var(--bg)" fillOpacity={1} />
                <Area type="monotone" dataKey="exp" stroke="#2fb67c" strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {!numbersMode && (
        <Card title="Contributions vs growth" right={crossover ? <span className="text-xs text-income">crossover at month {crossover} (~{Math.round(crossover / 12)}y)</span> : <span className="text-xs text-faint">no crossover in range</span>}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={growthData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(m) => `${Math.round(m / 12)}y`} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={44} />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100))} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="contributed" stackId="1" name="You put in" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.4} />
                <Area type="monotone" dataKey="growth" stackId="1" name="Market growth" stroke="#2fb67c" fill="#2fb67c" fillOpacity={0.4} />
                {crossover && <ReferenceLine x={crossover} stroke="#f5a524" strokeDasharray="4 4" label={{ value: 'crossover', fontSize: 10, fill: '#f5a524' }} />}
                <Line type="monotone" dataKey="growth" stroke="#2fb67c" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Year-by-year table (always available; the numbers-mode equivalent) */}
      <Card title="Year by year">
        <div className="overflow-x-auto">
          <table className="w-full text-sm num">
            <thead><tr className="text-faint text-xs text-left"><th className="pb-2">Year</th><th className="pb-2 text-right">Pessimistic</th><th className="pb-2 text-right">Expected</th><th className="pb-2 text-right">Optimistic</th><th className="pb-2 text-right">Real (exp)</th></tr></thead>
            <tbody className="divide-border">
              {Array.from({ length: Math.min(21, Math.floor(months / 12) + 1) }).map((_, y) => {
                const idx = y * 12;
                if (idx >= expected.points.length) return null;
                return (
                  <tr key={y}>
                    <td className="py-1.5">{y}</td>
                    <td className="py-1.5 text-right"><Money value={scenarios[0].points[idx].balance} className="text-sm" /></td>
                    <td className="py-1.5 text-right"><Money value={scenarios[1].points[idx].balance} className="text-sm" /></td>
                    <td className="py-1.5 text-right"><Money value={scenarios[2].points[idx].balance} className="text-sm" /></td>
                    <td className="py-1.5 text-right text-dim"><Money value={realValue(scenarios[1].points[idx].balance, data.settings.assumedInflationPct, y)} className="text-sm" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

const tooltipStyle = { background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' } as const;

function monthsUntil(iso: string): number {
  return Math.max(0, differenceInCalendarMonths(parseISO(iso), new Date()));
}
