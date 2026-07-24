import { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useStore } from '@/store/useStore';
import { Card, Money, StatTile, Derived, Pill, EmptyState } from '@/components/primitives';
import {
  amortisationSchedule,
  computeEquity,
  equityDriverSplit,
  staircasingCalculator,
  staircasingConstraint,
} from '@/lib/finance';
import { formatMonthKeyShort } from '@/lib/format';
import { toPence, toPounds } from '@/lib/finance/money';
import { differenceInCalendarYears, parseISO } from 'date-fns';

export default function PropertyScreen() {
  const data = useStore((s) => s.data)!;
  const numbersMode = data.settings.displayMode === 'numbers';
  const property = data.properties[0];
  const mortgage = data.mortgages[0];

  if (!property || !mortgage) return <EmptyState title="No property recorded" hint="Add a property and mortgage in Settings/seed." />;

  const equity = computeEquity({
    currentValuation: property.currentValuation,
    ownedSharePct: property.ownedSharePct,
    mortgageBalance: mortgage.currentBalance,
    sellingCostsPct: property.estimatedSellingCostsPct,
  });

  // Capital repaid vs market appreciation across valuation history (§4.7).
  const vals = [...data.valuations].filter((v) => v.propertyId === property.id).sort((a, b) => a.date.localeCompare(b.date));
  const split = vals.length >= 2
    ? equityDriverSplit({
        openValuation: vals[0].valuation,
        closeValuation: vals[vals.length - 1].valuation,
        ownedSharePct: property.ownedSharePct,
        openMortgageBalance: vals[0].mortgageBalance,
        closeMortgageBalance: vals[vals.length - 1].mortgageBalance,
      })
    : null;

  const equitySeries = vals.map((v) => {
    const e = computeEquity({ currentValuation: v.valuation, ownedSharePct: property.ownedSharePct, mortgageBalance: v.mortgageBalance });
    return { month: formatMonthKeyShort(v.date.slice(0, 7)), equity: toPounds(e.netEquity), ltv: e.ltvPct };
  });

  const schedule = useMemo(() => amortisationSchedule({
    principal: mortgage.currentBalance,
    annualRatePct: mortgage.interestRatePct,
    termMonths: mortgage.termMonthsRemaining,
  }), [mortgage]);
  const nextYearInterest = schedule.slice(0, 12).reduce((a, r) => a + r.interest, 0);
  const nextYearCapital = schedule.slice(0, 12).reduce((a, r) => a + r.capital, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Property — {property.address} {property.isSharedOwnership && <Pill tone="info">{property.ownedSharePct}% shared ownership</Pill>}</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="My gross equity" sub={<Derived explain="Owned share % × current valuation. The mortgage is secured against your share only, not the full market value.">share of value</Derived>}><Money value={equity.grossEquity} /></StatTile>
        <StatTile label="Net equity" sub="gross − mortgage"><Money value={equity.netEquity} /></StatTile>
        <StatTile label="If sold today" sub={`after ${property.estimatedSellingCostsPct}% costs`} accent="#2fb67c"><Money value={equity.netIfSoldToday} /></StatTile>
        <StatTile label="LTV" sub={<Derived explain="Mortgage ÷ your gross equity (your share), NOT the full property value.">on your share</Derived>}><span className="num">{equity.ltvPct.toFixed(1)}%</span></StatTile>
      </div>

      {split && (
        <Card title="Equity growth — what you earned vs what the market handed you">
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Capital repaid" accent="#3b82f6"><Money value={split.capitalRepaid} /></StatTile>
            <StatTile label="Market appreciation" accent="#f5a524"><Money value={split.marketAppreciation} /></StatTile>
            <StatTile label="Total growth"><Money value={split.totalGrowth} /></StatTile>
          </div>
        </Card>
      )}

      {!numbersMode && equitySeries.length >= 2 && (
        <Card title="Net equity & LTV over time">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={equitySeries} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} />
                <YAxis yAxisId="l" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} width={44} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11, fill: 'var(--text-faint)' }} tickFormatter={(v) => `${v.toFixed(0)}%`} width={40} />
                <Tooltip contentStyle={{ background: 'var(--bg-elev2)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line yAxisId="l" type="monotone" dataKey="equity" name="Net equity" stroke="#2fb67c" strokeWidth={2} dot={false} />
                <Line yAxisId="r" type="monotone" dataKey="ltv" name="LTV %" stroke="#f5a524" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card title="Mortgage" right={<span className="text-xs text-dim">{mortgage.lender} · {mortgage.interestRatePct}% {mortgage.rateType}</span>}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile label="Balance"><Money value={mortgage.currentBalance} /></StatTile>
          <StatTile label="Monthly payment"><Money value={mortgage.monthlyPayment} /></StatTile>
          <StatTile label="Interest next 12m" accent="#e5484d"><Money value={nextYearInterest} /></StatTile>
          <StatTile label="Capital next 12m" accent="#3b82f6"><Money value={nextYearCapital} /></StatTile>
        </div>
        {mortgage.fixedRateEndDate && (
          <p className="text-xs text-discretionary mt-3">Fixed rate ends {mortgage.fixedRateEndDate} → reverts to {mortgage.revertRatePct}% SVR. You'll be alerted 6 months before.</p>
        )}
      </Card>

      <StaircasingCard property={property} mortgage={mortgage} />
    </div>
  );
}

function StaircasingCard({ property, mortgage }: { property: import('@/types').Property; mortgage: import('@/types').Mortgage }) {
  const [addPct, setAddPct] = useState('10');
  const [fees, setFees] = useState('2500');
  const yearsSince = differenceInCalendarYears(new Date(), parseISO(property.purchaseDate));
  const [useOnePct, setUseOnePct] = useState(true);

  const constraint = staircasingConstraint(property.sharedOwnershipLeaseModel, yearsSince, useOnePct);
  const result = staircasingCalculator({
    additionalSharePct: Number(addPct) || 0,
    currentValuation: property.currentValuation,
    currentOwnedPct: property.ownedSharePct,
    monthlyRentOnUnownedShare: property.monthlyRentOnUnownedShare,
    feesPence: toPence(fees || '0'),
    additionalMortgageRatePct: mortgage.interestRatePct,
  });

  const belowMin = (Number(addPct) || 0) < constraint.minIncrementPct;

  return (
    <Card title="Staircasing calculator">
      <p className="text-xs text-dim mb-3">
        Lease: <span className="text-current">{property.sharedOwnershipLeaseModel}</span>. {constraint.note}
        {constraint.requiresRicsValuation && ' A RICS valuation is required.'}
      </p>
      {property.sharedOwnershipLeaseModel === 'NewModel2021to2026' && (
        <label className="flex items-center gap-2 text-sm mb-3"><input type="checkbox" checked={useOnePct} onChange={(e) => setUseOnePct(e.target.checked)} /> Use the 1%/yr HPI route (first 15 years)</label>
      )}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <label className="block"><span className="text-xs text-dim">Additional share (%)</span><input className="field num mt-1" value={addPct} onChange={(e) => setAddPct(e.target.value)} />
          {belowMin && <span className="text-xs text-essential">Below the {constraint.minIncrementPct}% minimum for this lease.</span>}
        </label>
        <label className="block"><span className="text-xs text-dim">Fees (£)</span><input className="field num mt-1" value={fees} onChange={(e) => setFees(e.target.value)} /></label>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Purchase cost"><Money value={result.purchaseCost} /></StatTile>
        <StatTile label="Total upfront"><Money value={result.totalUpfront} /></StatTile>
        <StatTile label="Rent saved/mo" accent="#2fb67c"><Money value={result.rentSavedPerMonth} /></StatTile>
        <StatTile label="Extra interest/mo" accent="#e5484d"><Money value={result.additionalMortgageInterestPerMonth} /></StatTile>
      </div>
      <div className="mt-3 card card-elev2 p-3 flex items-center justify-between text-sm">
        <span>New ownership {result.newOwnedPct}% · net benefit <Money value={result.netMonthlyBenefit} colour className="text-sm" />/mo</span>
        <span className="text-dim">Break-even: {result.breakEvenMonths === null ? 'never (costs exceed benefit)' : `${result.breakEvenMonths} months (~${(result.breakEvenMonths / 12).toFixed(1)}y)`}</span>
      </div>
    </Card>
  );
}
