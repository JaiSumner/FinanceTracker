import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  amortisationSchedule,
  monthlyPayment,
  overpaymentAllowance,
  overpaymentImpact,
  rateRevertImpact,
} from './mortgage';

describe('mortgage amortisation (§4.8)', () => {
  it('computes the standard monthly payment', () => {
    // £100,000 at 5% over 25 years (300 months) ≈ £584.59.
    const m = monthlyPayment(toPence(100000), 5, 300);
    expect(toPounds(m)).toBeCloseTo(584.59, 0);
  });

  it('handles a 0% rate as principal / term', () => {
    expect(monthlyPayment(toPence(12000), 0, 12)).toBe(toPence(1000));
  });

  it('schedule pays the balance to zero and splits interest/capital', () => {
    const sched = amortisationSchedule({ principal: toPence(100000), annualRatePct: 5, termMonths: 300 });
    expect(sched[sched.length - 1].balance).toBe(0);
    // Early payments are mostly interest; late payments mostly capital.
    expect(sched[0].interest).toBeGreaterThan(sched[0].capital);
    expect(sched[sched.length - 1].capital).toBeGreaterThan(sched[sched.length - 1].interest);
  });

  it('overpayments save interest and shave months', () => {
    const r = overpaymentImpact({
      principal: toPence(100000),
      annualRatePct: 5,
      termMonths: 300,
      monthlyOverpayment: toPence(200),
    });
    expect(r.monthsSaved).toBeGreaterThan(0);
    expect(r.interestSaved).toBeGreaterThan(0);
  });

  it('warns when overpayment exceeds the annual allowance', () => {
    const a = overpaymentAllowance({
      balance: toPence(100000),
      allowancePctPerYear: 10,
      overpaidThisYear: toPence(9000),
      proposedOverpayment: toPence(2000),
      earlyRepaymentChargePct: 3,
    });
    expect(a.allowancePence).toBe(toPence(10000));
    expect(a.wouldExceed).toBe(true);
    // £1,000 over the allowance × 3% ERC = £30.
    expect(toPounds(a.estimatedErcPence)).toBeCloseTo(30, 2);
  });

  it('projects the payment jump when a fix reverts to SVR', () => {
    const r = rateRevertImpact({
      balance: toPence(100000),
      currentRatePct: 4,
      revertRatePct: 7.5,
      termMonthsRemaining: 240,
    });
    expect(r.monthlyIncrease).toBeGreaterThan(0);
    expect(r.annualIncrease).toBe(r.monthlyIncrease * 12);
  });
});
