import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  computeNetPay,
  computeNetWorth,
  crossoverMonth,
  futureValue,
  projectSeries,
  realValue,
  rollingAverage,
  variance,
} from './calc';

describe('computeNetPay — the payslip anchor', () => {
  it('£41,200 gross, 8% net-pay pension → £2,546/month net (±£5)', () => {
    const r = computeNetPay(toPence(41200), 0.08, 0.15);
    expect(r.netMonthly).toBeGreaterThanOrEqual(toPence(2546) - 500);
    expect(r.netMonthly).toBeLessThanOrEqual(toPence(2546) + 500);
  });

  it('breaks gross down into the map figures', () => {
    const r = computeNetPay(toPence(41200), 0.08, 0.15);
    expect(toPounds(r.grossMonthly)).toBeCloseTo(3433.33, 1);
    expect(toPounds(r.pensionEmployeeMonthly)).toBeCloseTo(274.67, 1);
    expect(toPounds(r.pensionEmployerMonthly)).toBeCloseTo(515, 0);
    expect(toPounds(r.pensionTotalMonthly)).toBeCloseTo(789.67, 1);
    expect(toPounds(r.taxNiMonthly)).toBeCloseTo(613, 0);
  });
});

describe('projections', () => {
  it('projectSeries matches the closed form', () => {
    const months = 60;
    const series = projectSeries({ principal: toPence(1000), monthlyContribution: toPence(300), annualRatePct: 7, months });
    const closed = futureValue(toPence(1000), toPence(300), 7, months);
    expect(Math.abs(series[months].balance - closed)).toBeLessThan(50); // within 50p
  });

  it('steps the rate down on expiry', () => {
    const flat = projectSeries({ principal: toPence(10000), monthlyContribution: 0, annualRatePct: 5, months: 24 });
    const stepped = projectSeries({ principal: toPence(10000), monthlyContribution: 0, annualRatePct: 5, months: 24, rateStep: { afterMonth: 6, newAnnualRatePct: 2.9 } });
    expect(stepped[24].balance).toBeLessThan(flat[24].balance);
  });

  it('finds the contributions-vs-growth crossover', () => {
    const s = projectSeries({ principal: toPence(10000), monthlyContribution: toPence(100), annualRatePct: 10, months: 600 });
    const c = crossoverMonth(s);
    expect(c).toBeGreaterThan(0);
    expect(s[c!].growth).toBeGreaterThan(s[c!].contributed);
  });

  it('deflates to real terms', () => {
    expect(toPounds(realValue(toPence(10000), 2.8, 10))).toBeCloseTo(10000 / Math.pow(1.028, 10), 0);
  });

  it('guards a 0% rate', () => {
    expect(futureValue(toPence(1000), toPence(100), 0, 12)).toBe(toPence(1000 + 1200));
  });
});

describe('net worth filters', () => {
  const accts = [
    { balance: toPence(2000), includeInNetWorth: true, isPension: false, isProperty: false, isLiquid: true, archived: false },
    { balance: toPence(6000), includeInNetWorth: true, isPension: true, isProperty: false, isLiquid: false, archived: false },
    { balance: toPence(100000), includeInNetWorth: true, isPension: false, isProperty: true, isLiquid: false, archived: false },
    { balance: toPence(-90000), includeInNetWorth: true, isPension: false, isProperty: false, isLiquid: false, archived: false },
  ];
  it('sums everything by default', () => {
    expect(computeNetWorth(accts, { includePension: true, includeProperty: true, liquidOnly: false })).toBe(toPence(18000));
  });
  it('excludes pension and property when toggled', () => {
    expect(computeNetWorth(accts, { includePension: false, includeProperty: false, liquidOnly: false })).toBe(toPence(-88000));
  });
  it('liquid only keeps just liquid assets', () => {
    expect(computeNetWorth(accts, { includePension: true, includeProperty: true, liquidOnly: true })).toBe(toPence(2000));
  });
});

describe('plan vs actual', () => {
  it('flags overspend', () => {
    const v = variance(toPence(468), toPence(1340));
    expect(v.over).toBe(true);
    expect(v.diff).toBe(toPence(872));
  });
  it('flags underspend', () => {
    const v = variance(toPence(675), toPence(600));
    expect(v.over).toBe(false);
    expect(v.diff).toBe(toPence(-75));
  });
  it('rolling average over last 3', () => {
    expect(rollingAverage([toPence(400), toPence(500), toPence(600), toPence(900)])).toBe(toPence((500 + 600 + 900) / 3));
  });
});
