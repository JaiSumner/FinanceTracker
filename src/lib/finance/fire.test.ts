import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import { bridgePeriod, coastFireNumber, fireNumber, yearsToFi } from './fire';

describe('FIRE modelling (§4.12)', () => {
  it('FIRE number = annual essential spend × 100 / SWR', () => {
    // £20,000/yr at 3.5% SWR → £571,428.57.
    const fn = fireNumber(toPence(20000), 3.5);
    expect(toPounds(fn)).toBeCloseTo((20000 * 100) / 3.5, 0);
  });

  it('Coast FIRE discounts the FIRE number back to today', () => {
    const fn = fireNumber(toPence(20000), 3.5);
    const coast = coastFireNumber({ fireNumber: fn, realReturnPct: 5, years: 20 });
    expect(coast).toBeLessThan(fn);
    expect(toPounds(coast)).toBeCloseTo(toPounds(fn) / Math.pow(1.05, 20), 0);
  });

  it('bridge period funds the FI-to-pension-access gap on its own (§4.12)', () => {
    // FI at 40, pension at 57 → 17-year bridge at £20k/yr, no growth = £340k.
    const b = bridgePeriod({
      fireAge: 40,
      pensionAccessAge: 57,
      annualSpend: toPence(20000),
      currentAccessiblePot: toPence(50000),
    });
    expect(b.yearsInBridge).toBe(17);
    expect(b.bridgeTargetPence).toBe(toPence(340000));
    expect(b.onTrackForBridge).toBe(false);
    expect(b.shortfallPence).toBe(toPence(290000));
  });

  it('years-to-FI projects from an actual monthly savings amount', () => {
    const r = yearsToFi({
      currentPot: toPence(10000),
      monthlySavings: toPence(1000),
      targetPence: toPence(100000),
      realReturnPct: 4,
    });
    expect(r.reachable).toBe(true);
    expect(r.years).toBeGreaterThan(0);
  });

  it('reports unreachable when nothing is saved and no growth', () => {
    const r = yearsToFi({
      currentPot: toPence(10000),
      monthlySavings: 0,
      targetPence: toPence(100000),
      realReturnPct: 0,
    });
    expect(r.reachable).toBe(false);
  });
});
