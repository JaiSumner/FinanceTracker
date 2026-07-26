import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from 'recharts';
import { useStore } from '@/store';
import { Card, Money } from '@/components/ui';
import { crossoverMonth, projectSeries, realValue } from '@/lib/calc';
import { fmt } from '@/lib/format';
import { sumPence, toPounds } from '@/lib/money';
import { differenceInCalendarMonths, parseISO } from 'date-fns';
import type { Account } from '@/types';

const HORIZONS: [string, number][] = [['6 months', 6], ['1 year', 12], ['2 years', 24], ['5 years', 60], ['10 years', 120]];

export default function Future() {
  const data = useStore((s) => s.data)!;
  const numbers = data.settings.displayMode === 'numbers';
  const inflation = data.settings.inflationPct;

  const savingsPots = data.accounts.filter((a) => !a.archived && ['Savings', 'CashISA', 'StocksISA', 'Crypto'].includes(a.type));
  const principal = sumPence(savingsPots.map((a) => a.balance));
  const plannedMonthly = sumPence(data.settings.plannedSavings.map((l) => l.amount));

  const [months, setMonths] = useState(60);
  const [monthly, setMonthly] = useState(plannedMonthly);

  const scenarios = useMemo(() => ({
    pess: projectSeries({ principal, monthlyContribution: monthly, annualRatePct: 3, months }),
    exp: projectSeries({ principal, monthlyContribution: monthly, annualRatePct: 7, months }),
    opt: projectSeries({ principal, monthlyContribution: monthly, annualRatePct: 10, months }),
  }), [principal, monthly, months]);

  const years = months / 12;
  const expFinal = scenarios.exp[months].balance;
  const crossover = crossoverMonth(scenarios.exp);

  const stack = scenarios.exp.filter((_, i) => i % Math.max(1, Math.round(months / 40)) === 0).map((p) => ({ month: p.month, contributed: toPounds(p.contributed), growth: toPounds(p.growth) }));

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Future</h1>

      <Card>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {HORIZONS.map(([label, m]) => (
            <button key={m} onClick={() => setMonths(m)} className="tag" style={months === m ? { background: 'var(--accent)', color: '#04120c', borderColor: 'var(--accent)' } : {}}>{label}</button>
          ))}
        </div>
        <p className="text-sm text-dim">If I keep saving <Money value={monthly} className="text-sm" />/month at these rates, in {years % 1 === 0 ? years : years.toFixed(1)} years I'll have</p>
        <Money value={expFinal} className="text-3xl text-income block mt-1" />
        <p className="text-sm text-dim mt-1">That's <Money value={realValue(expFinal, inflation, years)} className="text-sm" /> in today's money (after {inflation}% inflation).</p>

        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
          <Scenario label="Pessimistic 3%" value={scenarios.pess[months].balance} />
          <Scenario label="Expected 7%" value={scenarios.exp[months].balance} accent />
          <Scenario label="Optimistic 10%" value={scenarios.opt[months].balance} />
        </div>

        <div className="mt-4">
          <label className="text-xs text-dim">Adjust monthly saving: <span className="num text-current">{fmt(monthly)}</span></label>
          <input type="range" min={0} max={200000} step={2500} value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} className="w-full mt-1" />
        </div>
      </Card>

      {!numbers ? (
        <Card title="Contributions vs growth" right={crossover ? <span className="text-xs text-income">growth overtakes at {(crossover / 12).toFixed(1)}y</span> : <span className="text-xs text-faint">no crossover yet</span>}>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stack} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--faint)' }} tickFormatter={(m) => `${Math.round(m / 12)}y`} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={42} />
                <Tooltip formatter={(v: number) => fmt(Math.round(v * 100))} contentStyle={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="contributed" stackId="1" name="You put in" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.4} />
                <Area type="monotone" dataKey="growth" stackId="1" name="Growth" stroke="#2fb67c" fill="#2fb67c" fillOpacity={0.4} />
                {crossover && <ReferenceLine x={crossover} stroke="#f5a524" strokeDasharray="4 4" />}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : (
        <Card title="Year by year (expected 7%)">
          <table className="w-full text-sm num"><thead><tr className="text-faint text-xs text-left"><th className="pb-2">Year</th><th className="pb-2 text-right">Balance</th><th className="pb-2 text-right">You put in</th><th className="pb-2 text-right">Growth</th></tr></thead>
            <tbody className="divide-app">{Array.from({ length: Math.floor(months / 12) + 1 }).map((_, y) => { const pt = scenarios.exp[y * 12]; if (!pt) return null; return <tr key={y}><td className="py-1.5">{y}</td><td className="py-1.5 text-right"><Money value={pt.balance} className="text-sm" /></td><td className="py-1.5 text-right text-savings"><Money value={pt.contributed} className="text-sm" /></td><td className="py-1.5 text-right text-income"><Money value={pt.growth} className="text-sm" /></td></tr>; })}</tbody>
          </table>
        </Card>
      )}

      <Card title="Per pot (its own rate, stepping down on expiry)">
        <table className="w-full text-sm num">
          <thead><tr className="text-faint text-xs text-left"><th className="pb-2">Pot</th><th className="pb-2 text-right">Now</th><th className="pb-2 text-right">Rate</th><th className="pb-2 text-right">In {years % 1 === 0 ? years : years.toFixed(1)}y</th></tr></thead>
          <tbody className="divide-app">
            {savingsPots.map((a) => {
              const proj = projectPot(a, months);
              return (
                <tr key={a.id}>
                  <td className="py-1.5 flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: a.colour }} />{a.name}</td>
                  <td className="py-1.5 text-right"><Money value={a.balance} className="text-sm" /></td>
                  <td className="py-1.5 text-right text-dim">{a.interestRatePct}%{a.rateExpiryDate ? '→' + a.rateAfterExpiryPct + '%' : ''}</td>
                  <td className="py-1.5 text-right text-income"><Money value={proj} className="text-sm" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-xs text-faint mt-2">Boosted rates step down to the revert rate on their expiry date — not assumed forever.</p>
      </Card>
    </div>
  );
}

function projectPot(a: Account, months: number): number {
  const rateStep = a.rateExpiryDate && a.rateAfterExpiryPct != null
    ? { afterMonth: Math.max(0, differenceInCalendarMonths(parseISO(a.rateExpiryDate), new Date())), newAnnualRatePct: a.rateAfterExpiryPct }
    : undefined;
  const series = projectSeries({ principal: a.balance, monthlyContribution: 0, annualRatePct: a.interestRatePct, months, rateStep });
  return series[months].balance;
}

function Scenario({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="card-2 p-2">
      <div className="text-[0.65rem] text-dim">{label}</div>
      <Money value={value} whole className={`text-sm ${accent ? 'text-income' : ''}`} />
    </div>
  );
}
