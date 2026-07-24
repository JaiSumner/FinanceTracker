import { describe, expect, it } from 'vitest';
import { toPence } from './money';
import { sinkingFund, totalSinkingCommitment } from './sinkingFund';

describe('sinking funds (§5.4)', () => {
  it('computes the required monthly contribution', () => {
    // Need £1,775 by December from £0 now (July) → ~5 months.
    const r = sinkingFund({
      targetAmount: toPence(1775),
      targetDate: new Date('2026-12-01'),
      currentBalance: 0,
      today: new Date('2026-07-01'),
    });
    expect(r.monthsRemaining).toBe(5);
    expect(r.requiredMonthly).toBe(toPence(355)); // 1775 / 5
  });

  it('flags being behind schedule', () => {
    const r = sinkingFund({
      targetAmount: toPence(1200),
      targetDate: new Date('2027-01-01'),
      currentBalance: toPence(100),
      today: new Date('2026-07-01'),
      startDate: new Date('2026-01-01'),
    });
    // Half the year elapsed → should be ~£600, only have £100.
    expect(r.behindBy).toBeGreaterThan(0);
    expect(r.onTrack).toBe(false);
  });

  it('sums a combined monthly commitment', () => {
    const a = sinkingFund({ targetAmount: toPence(600), targetDate: new Date('2026-12-01'), currentBalance: 0, today: new Date('2026-06-01') });
    const b = sinkingFund({ targetAmount: toPence(1200), targetDate: new Date('2026-12-01'), currentBalance: 0, today: new Date('2026-06-01') });
    expect(totalSinkingCommitment([a, b])).toBe(a.requiredMonthly + b.requiredMonthly);
  });
});
