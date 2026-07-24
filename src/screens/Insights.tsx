import { useMemo } from 'react';
import { useStore } from '@/store/useStore';
import { Card, Money, Pill, EmptyState } from '@/components/primitives';
import { buildInsights, categoryStats, merchantAnalysis } from '@/lib/insights';
import { computeSavingsRate } from '@/lib/finance';
import { changeAttribution, monthTotals, sortedSnapshots } from '@/lib/derive';

export default function Insights() {
  const data = useStore((s) => s.data)!;
  const insights = useMemo(() => buildInsights(data), [data]);
  const stats = useMemo(() => categoryStats(data), [data]);
  const merchants = useMemo(() => merchantAnalysis(data), [data]);

  // Honest savings rate (§4.11)
  const snaps = sortedSnapshots(data);
  const last = snaps[snaps.length - 1];
  const attribution = changeAttribution(data);
  const totals = last ? monthTotals(last) : null;
  const savingsRate = totals && attribution
    ? computeSavingsRate({
        netWorthChange: attribution.total,
        marketGrowth: attribution.investmentGrowth + attribution.propertyAppreciation,
        amountTransferredToSavings: totals.savings,
        totalNetIncome: totals.income,
      })
    : null;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Insights</h1>

      {savingsRate && (
        <Card title="Your honest savings rate">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-dim">True savings rate</div>
              <div className="num text-3xl text-income">{savingsRate.trueSavingsRatePct.toFixed(1)}%</div>
              <p className="text-xs text-faint mt-1">Net-worth change excluding market growth, over net income. This is what you actually kept.</p>
            </div>
            <div>
              <div className="text-xs text-dim">Naive rate (transfers ÷ income)</div>
              <div className="num text-3xl text-dim">{savingsRate.naiveSavingsRatePct.toFixed(1)}%</div>
              <p className="text-xs text-faint mt-1">The flattering number most apps show. It counts transfers that may come straight back out.</p>
            </div>
          </div>
          {Math.abs(savingsRate.differencePts) > 1 && (
            <p className="text-sm text-discretionary mt-3">The naive figure overstates your saving by {Math.abs(savingsRate.differencePts).toFixed(1)} percentage points.</p>
          )}
        </Card>
      )}

      {insights.length === 0 ? (
        <EmptyState title="Not enough data yet" hint="Fill in a few months to unlock observations." />
      ) : (
        <Card title="Observations">
          <ul className="space-y-2.5">
            {insights.map((i) => (
              <li key={i.id} className="flex items-start gap-2.5 text-sm">
                <Pill tone={i.tone}>{i.tone}</Pill>
                <span>{i.text}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Category trends (this month · 3-mo avg · vs last)">
          <table className="w-full text-sm num">
            <tbody className="divide-border">
              {stats.slice(0, 12).map((s) => (
                <tr key={s.category}>
                  <td className="py-1.5">{s.category}</td>
                  <td className="py-1.5 text-right"><Money value={s.total} className="text-sm" /></td>
                  <td className="py-1.5 text-right text-dim"><Money value={s.rolling3} className="text-sm" /></td>
                  <td className="py-1.5 text-right"><Money value={s.momVariance} colour showSign className="text-sm" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Top merchants">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-dim mb-1">By spend</div>
              {merchants.bySpend.map((m) => (
                <div key={m.merchant} className="flex justify-between text-sm py-0.5"><span className="truncate">{m.merchant}</span><Money value={m.total} className="text-sm" /></div>
              ))}
            </div>
            <div>
              <div className="text-xs text-dim mb-1">By frequency</div>
              {merchants.byFrequency.map((m) => (
                <div key={m.merchant} className="flex justify-between text-sm py-0.5"><span className="truncate">{m.merchant}</span><span className="num text-faint">{m.count}×</span></div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
