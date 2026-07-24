import { useMemo } from 'react';
import { ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useStore } from '@/store/useStore';
import { Card, Money, StatTile, Pct, Derived, EmptyState } from '@/components/primitives';
import { accountGrowthHistory, sortedSnapshots } from '@/lib/derive';
import {
  checkAnnualAllowance,
  CONSTANTS,
  rollingAnnualised,
  crossoverMonth,
  projectSeries,
} from '@/lib/finance';
import { formatMoney, formatMonthKeyShort } from '@/lib/format';
import { toPounds } from '@/lib/finance/money';

export default function PensionScreen() {
  const data = useStore((s) => s.data)!;
  const numbersMode = data.settings.displayMode === 'numbers';
  const pension = data.accounts.find((a) => a.type === 'Pension');
  if (!pension) return <EmptyState title="No pension account" hint="Add a Pension account to track growth." />;

  const growth = useMemo(() => accountGrowthHistory(data, pension.id), [data, pension.id]);
  const snaps = sortedSnapshots(data);
  const roll3 = rollingAnnualised(growth.periods, 3);
  const roll6 = rollingAnnualised(growth.periods, 6);
  const roll12 = rollingAnnualised(growth.periods, 12);

  const thisYearContribution = snaps
    .filter((s) => s.month >= `${new Date().getFullYear()}-04`)
    .reduce((a, s) => a + s.pensionContributionEmployee + s.pensionContributionEmployer, 0);
  const aa = checkAnnualAllowance({ thisYearContribution });

  const chartData = snaps.map((s, i) => {
    const period = growth.periods[i - 1];
    return {
      month: formatMonthKeyShort(s.month),
      balance: toPounds(s.pensionBalance),
      contributed: toPounds(s.pensionContributionEmployee + s.pensionContributionEmployer),
      gain: period ? toPounds(period.investmentGain) : 0,
    };
  });

  // Projection to pension access age.
  const monthlyContribution = snaps.length ? snaps[snaps.length - 1].pensionContributionEmployee + snaps[snaps.length - 1].pensionContributionEmployer : 0;
  const age = new Date().getFullYear() - new Date(data.settings.dateOfBirth).getFullYear();
  const monthsToAccess = Math.max(12, (data.settings.pensionAccessAge - age) * 12);
  const projected = projectSeries({ principal: pension.openingBalance + (snaps[snaps.length - 1]?.pensionBalance ?? 0) - pension.openingBalance, monthlyContribution, annualRatePct: 7, months: monthsToAccess });
  const projBalance = projected[projected.length - 1]?.balance ?? 0;
  const crossover = crossoverMonth(projected);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Pension</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Current balance"><Money value={snaps[snaps.length - 1]?.pensionBalance ?? pension.openingBalance} /></StatTile>
        <StatTile label="You put in" sub="cumulative" accent="#3b82f6"><Money value={growth.cumulative.totalContributed} /></StatTile>
        <StatTile label="Market growth" sub={<Derived explain="Closing − opening − contributions each month, summed. Positive means the market grew your pot beyond what you paid in.">since inception</Derived>} accent={growth.cumulative.totalGain >= 0 ? '#2fb67c' : '#e5484d'}><Money value={growth.cumulative.totalGain} colour /></StatTile>
        <StatTile label="Growth on contributions"><Pct value={growth.cumulative.gainPct} /></StatTile>
      </div>

      <Card title="Your contributions vs market growth" right={<span className="text-xs text-dim">a rising balance can still hide a falling market</span>}>
        {!numbersMode && chartData.length >= 2 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={44} />
                <Tooltip formatter={(v: number) => formatMoney(Math.round(v * 100))} contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="contributed" name="Contributed" fill="#3b82f6" opacity={0.5} />
                <Bar dataKey="gain" name="Market gain" fill="#2fb67c" opacity={0.7} />
                <Line type="monotone" dataKey="balance" name="Balance" stroke="#8b5cf6" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <table className="w-full text-sm num">
            <thead><tr className="text-faint text-xs text-left"><th className="pb-2">Month</th><th className="pb-2 text-right">Balance</th><th className="pb-2 text-right">Contributed</th><th className="pb-2 text-right">Market gain</th></tr></thead>
            <tbody className="divide-border">
              {chartData.map((d) => <tr key={d.month}><td className="py-1.5">{d.month}</td><td className="py-1.5 text-right">{formatMoney(Math.round(d.balance * 100))}</td><td className="py-1.5 text-right text-savings">{formatMoney(Math.round(d.contributed * 100))}</td><td className="py-1.5 text-right" style={{ color: d.gain >= 0 ? '#2fb67c' : '#e5484d' }}>{formatMoney(Math.round(d.gain * 100))}</td></tr>)}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Modified Dietz returns (annualised)">
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="3-month">{roll3 !== null ? <Pct value={roll3} /> : <span className="text-faint">—</span>}</StatTile>
            <StatTile label="6-month">{roll6 !== null ? <Pct value={roll6} /> : <span className="text-faint">—</span>}</StatTile>
            <StatTile label="12-month">{roll12 !== null ? <Pct value={roll12} /> : <span className="text-faint">—</span>}</StatTile>
          </div>
          <p className="text-xs text-faint mt-3">Modified Dietz weights mid-period contributions so they don't distort the return.</p>
        </Card>

        <Card title="Annual allowance">
          <div className="flex items-end justify-between">
            <Money value={thisYearContribution} className="text-2xl" />
            <span className="text-sm text-dim">of {formatMoney(CONSTANTS.pensionAnnualAllowance)}</span>
          </div>
          <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-elev2)' }}>
            <div className="h-full" style={{ width: `${Math.min(100, (thisYearContribution / CONSTANTS.pensionAnnualAllowance) * 100)}%`, background: aa.exceeds ? '#e5484d' : '#8b5cf6' }} />
          </div>
          {aa.exceeds ? <p className="text-xs text-essential mt-2">Over the annual allowance by {formatMoney(aa.excess)} — check carry-forward.</p> : <p className="text-xs text-faint mt-2">{formatMoney(aa.availableAllowance - thisYearContribution)} headroom this year.</p>}
        </Card>
      </div>

      <Card title={`Projection to access age (${data.settings.pensionAccessAge})`} right={crossover ? <span className="text-xs text-income">growth overtakes contributions at ~{Math.round(crossover / 12)}y</span> : undefined}>
        <div className="flex items-end justify-between">
          <div><span className="text-xs text-dim">Projected pot at 7% p.a.</span><Money value={projBalance} className="text-2xl block" /></div>
          <p className="text-xs text-faint max-w-xs text-right">Access age is legislated to rise — it may be higher than {data.settings.pensionAccessAge} by the time you retire.</p>
        </div>
      </Card>
    </div>
  );
}

const tooltipStyle = { background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' } as const;
