import { describe, expect, it } from 'vitest';
import { toPence } from './money';
import { computeSavingsRate, detectRoundTrips, type Movement } from './savingsRate';

describe('honest savings rate (§4.11)', () => {
  it('true rate excludes market growth; naive counts transfers', () => {
    const r = computeSavingsRate({
      netWorthChange: toPence(1000),
      marketGrowth: toPence(600),
      amountTransferredToSavings: toPence(800),
      totalNetIncome: toPence(3000),
    });
    // true = (1000 − 600)/3000 = 13.3%; naive = 800/3000 = 26.7%.
    expect(r.trueSavingsRatePct).toBeCloseTo((400 / 3000) * 100, 3);
    expect(r.naiveSavingsRatePct).toBeCloseTo((800 / 3000) * 100, 3);
    expect(r.differencePts).toBeGreaterThan(0);
  });
});

describe('round-trip detection (§4.11)', () => {
  it('flags money that returns to current within 45 days', () => {
    const into: Movement[] = [
      { date: new Date('2026-06-01'), amount: toPence(600), fromAccountId: 'cur', toAccountId: 'sav' },
    ];
    const out: Movement[] = [
      { date: new Date('2026-06-12'), amount: toPence(520), fromAccountId: 'sav', toAccountId: 'cur' },
    ];
    const trips = detectRoundTrips({ movementsIntoSavings: into, movementsOutOfSavings: out });
    expect(trips).toHaveLength(1);
    expect(trips[0].daysBetween).toBe(11);
    expect(trips[0].returnedPct).toBeCloseTo((520 / 600) * 100, 3);
  });

  it('ignores returns outside the window', () => {
    const into: Movement[] = [
      { date: new Date('2026-06-01'), amount: toPence(600), fromAccountId: 'cur', toAccountId: 'sav' },
    ];
    const out: Movement[] = [
      { date: new Date('2026-08-01'), amount: toPence(600), fromAccountId: 'sav', toAccountId: 'cur' },
    ];
    expect(detectRoundTrips({ movementsIntoSavings: into, movementsOutOfSavings: out })).toHaveLength(0);
  });

  it('does not flag a small partial withdrawal', () => {
    const into: Movement[] = [
      { date: new Date('2026-06-01'), amount: toPence(600), fromAccountId: 'cur', toAccountId: 'sav' },
    ];
    const out: Movement[] = [
      { date: new Date('2026-06-10'), amount: toPence(100), fromAccountId: 'sav', toAccountId: 'cur' },
    ];
    expect(detectRoundTrips({ movementsIntoSavings: into, movementsOutOfSavings: out })).toHaveLength(0);
  });
});
