import { describe, expect, it } from 'vitest';
import { toPence } from './money';
import { computeSafeToSpend } from './safeToSpend';

describe('safe-to-spend float engine (§4.9)', () => {
  const today = new Date('2026-07-10');
  const nextPayday = new Date('2026-07-24');

  it('subtracts the Amex statement, committed spend, mandatory, savings, and buffer', () => {
    const r = computeSafeToSpend({
      currentAccountClearedBalance: toPence(2000),
      creditCardStatementBalance: toPence(600),
      creditCardSpendSinceStatement: toPence(150),
      mandatoryStillDueBeforePayday: toPence(400),
      plannedSavingsNotYetMade: toPence(300),
      emergencyBuffer: toPence(200),
      today,
      nextPayday,
    });
    // 2000 − 600 − 150 − 400 − 300 − 200 = £350.
    expect(r.safeToSpend).toBe(toPence(350));
    expect(r.isNegative).toBe(false);
    expect(r.lines).toHaveLength(6);
  });

  it('counts days until payday and derives £/day', () => {
    const r = computeSafeToSpend({
      currentAccountClearedBalance: toPence(1400),
      creditCardStatementBalance: 0,
      creditCardSpendSinceStatement: 0,
      mandatoryStillDueBeforePayday: 0,
      plannedSavingsNotYetMade: 0,
      emergencyBuffer: toPence(200),
      today,
      nextPayday,
    });
    expect(r.daysUntilPayday).toBe(14);
    // (1400 − 200) / 14 = £85.71/day.
    expect(r.perDayRemaining).toBe(Math.round(toPence(1200) / 14));
  });

  it('goes negative bluntly rather than hiding it', () => {
    const r = computeSafeToSpend({
      currentAccountClearedBalance: toPence(500),
      creditCardStatementBalance: toPence(600),
      creditCardSpendSinceStatement: toPence(100),
      mandatoryStillDueBeforePayday: toPence(200),
      plannedSavingsNotYetMade: 0,
      emergencyBuffer: toPence(200),
      today,
      nextPayday,
    });
    expect(r.safeToSpend).toBeLessThan(0);
    expect(r.isNegative).toBe(true);
  });
});
