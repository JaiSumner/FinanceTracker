import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  computeEquity,
  equityDriverSplit,
  staircasingCalculator,
  staircasingConstraint,
} from './property';

describe('shared-ownership equity (§4.7)', () => {
  it('mortgage is secured against my share only, not full value', () => {
    // 40% of a £250,000 flat = £100,000 gross equity, £80,000 mortgage.
    const r = computeEquity({
      currentValuation: toPence(250000),
      ownedSharePct: 40,
      mortgageBalance: toPence(80000),
      sellingCostsPct: 2.5,
    });
    expect(r.grossEquity).toBe(toPence(100000));
    expect(r.netEquity).toBe(toPence(20000));
    // LTV is against my £100k share, NOT the £250k full value → 80%, not 32%.
    expect(r.ltvPct).toBeCloseTo(80, 5);
  });

  it('nets selling costs when sold today', () => {
    const r = computeEquity({
      currentValuation: toPence(250000),
      ownedSharePct: 40,
      mortgageBalance: toPence(80000),
      sellingCostsPct: 2.5,
    });
    // selling costs = 2.5% of my £100k share = £2,500.
    expect(r.netIfSoldToday).toBe(toPence(20000) - toPence(2500));
  });

  it('splits equity growth into capital repaid vs market appreciation (§4.10)', () => {
    const s = equityDriverSplit({
      openValuation: toPence(250000),
      closeValuation: toPence(260000),
      ownedSharePct: 40,
      openMortgageBalance: toPence(80000),
      closeMortgageBalance: toPence(79500),
    });
    expect(s.marketAppreciation).toBe(toPence(4000)); // 40% of £10k
    expect(s.capitalRepaid).toBe(toPence(500));
    expect(s.totalGrowth).toBe(toPence(4500));
  });
});

describe('staircasing (§4.7)', () => {
  it('constrains increments by lease model', () => {
    const newModel = staircasingConstraint('NewModel2021to2026', 3, true);
    expect(newModel.minIncrementPct).toBe(1);
    expect(newModel.requiresRicsValuation).toBe(false);

    const pre2021 = staircasingConstraint('Pre2021', 3, false);
    expect(pre2021.minIncrementPct).toBe(10);
    expect(pre2021.requiresRicsValuation).toBe(true);
  });

  it('models rent reduction, extra interest, and break-even', () => {
    const r = staircasingCalculator({
      additionalSharePct: 10,
      currentValuation: toPence(250000),
      currentOwnedPct: 40,
      monthlyRentOnUnownedShare: toPence(300),
      feesPence: toPence(2000),
      additionalMortgageRatePct: 5,
    });
    expect(r.purchaseCost).toBe(toPence(25000)); // 10% of £250k
    expect(r.totalUpfront).toBe(toPence(27000));
    expect(r.newOwnedPct).toBe(50);
    // Rent falls proportionally: unowned 60% → 50%, so £300 × 50/60 = £250.
    expect(r.newRent).toBe(toPence(250));
    expect(r.rentSavedPerMonth).toBe(toPence(50));
    expect(r.breakEvenMonths === null || r.breakEvenMonths > 0).toBe(true);
  });
});
