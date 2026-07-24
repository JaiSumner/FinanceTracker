import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  attributeGrowth,
  contributionWeight,
  cumulativeAttribution,
  rollingAnnualised,
} from './investmentGrowth';

describe('growth attribution (§4.3)', () => {
  it('separates contributions from market gain', () => {
    // Opening £6,000, I paid in £790, closing £7,000 → market gain £210.
    const r = attributeGrowth(toPence(6000), toPence(7000), [
      { amount: toPence(790), weight: 0.5 },
    ]);
    expect(r.totalContributions).toBe(toPence(790));
    expect(r.investmentGain).toBe(toPence(210));
    expect(r.isGain).toBe(true);
  });

  it('a rising balance can still be a market loss', () => {
    // Balance went UP £100 but I paid in £300 → market LOST £200.
    const r = attributeGrowth(toPence(6000), toPence(6100), [
      { amount: toPence(300), weight: 0.5 },
    ]);
    expect(r.investmentGain).toBe(toPence(-200));
    expect(r.isGain).toBe(false);
  });

  it('uses Modified Dietz weighting so mid-period money does not distort return', () => {
    // Contribution weighted 0.5 → denominator = opening + 0.5×contribution.
    const r = attributeGrowth(toPence(10000), toPence(11000), [
      { amount: toPence(500), weight: 0.5 },
    ]);
    // gain = 1000 − 500 = 500; denom = 10000 + 250 = 10250; return = 4.878%.
    expect(r.returnPct).toBeCloseTo((500 / 10250) * 100, 3);
  });

  it('annualises a monthly return', () => {
    const r = attributeGrowth(toPence(10000), toPence(10100), []);
    // 1% monthly → (1.01^12 − 1) ≈ 12.68%.
    expect(r.annualisedPct).toBeCloseTo((Math.pow(1.01, 12) - 1) * 100, 4);
  });
});

describe('contribution weighting', () => {
  it('defaults to 0.5 when date unknown', () => {
    expect(contributionWeight(null, 30)).toBe(0.5);
  });
  it('weights by fraction of period remaining after the date', () => {
    expect(contributionWeight(10, 30)).toBeCloseTo(20 / 30, 5);
  });
});

describe('cumulative and rolling (§4.3)', () => {
  it('sums contributions vs gains since inception', () => {
    const periods = [
      attributeGrowth(toPence(1000), toPence(1100), [{ amount: toPence(50), weight: 0.5 }]),
      attributeGrowth(toPence(1100), toPence(1250), [{ amount: toPence(50), weight: 0.5 }]),
    ];
    const c = cumulativeAttribution(periods);
    expect(c.totalContributed).toBe(toPence(100));
    expect(toPounds(c.totalGain)).toBeCloseTo(50 + 100, 2);
  });
  it('returns null rolling window when insufficient history', () => {
    const one = [attributeGrowth(toPence(1000), toPence(1010), [])];
    expect(rollingAnnualised(one, 3)).toBeNull();
  });
});
