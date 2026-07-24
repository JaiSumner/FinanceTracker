import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  annualInterest,
  isaAllowanceStatus,
  lisaStatus,
  personalSavingsAllowance,
  projectPsaUsage,
  taxOnSavingsInterest,
  taxYearEnd,
} from './savings';

describe('Personal Savings Allowance (§4.5)', () => {
  it('is £1,000 basic / £500 higher / £0 additional', () => {
    expect(personalSavingsAllowance('basic')).toBe(toPence(1000));
    expect(personalSavingsAllowance('higher')).toBe(toPence(500));
    expect(personalSavingsAllowance('additional')).toBe(0);
  });

  it('taxes only interest above the PSA at the marginal rate', () => {
    const r = taxOnSavingsInterest({ taxableInterest: toPence(1500), band: 'basic' });
    expect(r.interestWithinPsa).toBe(toPence(1000));
    expect(r.interestAbovePsa).toBe(toPence(500));
    expect(toPounds(r.taxDue)).toBeCloseTo(500 * 0.2, 2);
  });

  it('supports the announced 22/42/47 toggle', () => {
    const current = taxOnSavingsInterest({ taxableInterest: toPence(2000), band: 'basic' });
    const announced = taxOnSavingsInterest({ taxableInterest: toPence(2000), band: 'basic', useAnnouncedRates: true });
    expect(announced.taxDue).toBeGreaterThan(current.taxDue);
    expect(toPounds(announced.taxDue)).toBeCloseTo(1000 * 0.22, 2);
  });
});

describe('interest projection (§4.5)', () => {
  it('applies AER over a full year', () => {
    const interest = annualInterest(toPence(10000), 5);
    expect(toPounds(interest)).toBeCloseTo(500, 0);
  });

  it('warns as PSA is approached', () => {
    const p = projectPsaUsage([toPence(850)], 'basic');
    expect(p.approaching).toBe(true);
    expect(p.exceeds).toBe(false);
    const over = projectPsaUsage([toPence(1200)], 'basic');
    expect(over.exceeds).toBe(true);
  });
});

describe('ISA allowance tracking (§4.6)', () => {
  it('tracks used, remaining, and permanent loss', () => {
    const s = isaAllowanceStatus({ subscribedThisYear: toPence(8000), today: new Date('2026-07-24') });
    expect(s.used).toBe(toPence(8000));
    expect(s.remaining).toBe(toPence(12000));
    expect(s.willPermanentlyLose).toBe(toPence(12000));
    expect(s.pctUsed).toBeCloseTo(40, 5);
  });

  it('computes the 5 April tax-year end and days remaining', () => {
    const end = taxYearEnd(new Date('2026-07-24'));
    expect(end.getFullYear()).toBe(2027);
    expect(end.getMonth()).toBe(3); // April
    expect(end.getDate()).toBe(5);
  });

  it('LISA adds the 25% government bonus', () => {
    const l = lisaStatus({ subscribedThisYear: toPence(4000), today: new Date('2026-07-24') });
    expect(l.bonusEarned).toBe(toPence(1000));
    expect(l.remaining).toBe(0);
  });
});
