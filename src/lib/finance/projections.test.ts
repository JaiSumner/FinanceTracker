import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  crossoverMonth,
  futureValue,
  projectScenarios,
  projectSeries,
  realValue,
} from './projections';

describe('futureValue (§4.4)', () => {
  it('compounds a lump sum with no contributions', () => {
    // £10,000 at 7% for 10 years, monthly compounding.
    const fv = futureValue({
      principal: toPence(10000),
      pmt: 0,
      annualRate: 0.07,
      years: 10,
    });
    const expected = 10000 * Math.pow(1 + 0.07 / 12, 120);
    expect(toPounds(fv)).toBeCloseTo(expected, 0);
  });

  it('adds an ordinary annuity of monthly contributions', () => {
    const fv = futureValue({
      principal: 0,
      pmt: toPence(600),
      annualRate: 0.05,
      years: 5,
    });
    const i = 0.05 / 12;
    const n = 60;
    const expected = 600 * ((Math.pow(1 + i, n) - 1) / i);
    expect(toPounds(fv)).toBeCloseTo(expected, 0);
  });

  it('annuity-due (start of period) beats ordinary', () => {
    const start = futureValue({ principal: 0, pmt: toPence(600), annualRate: 0.05, years: 5, timing: 'start' });
    const end = futureValue({ principal: 0, pmt: toPence(600), annualRate: 0.05, years: 5, timing: 'end' });
    expect(start).toBeGreaterThan(end);
  });

  it('guards r = 0 → principal + pmt × periods', () => {
    const fv = futureValue({ principal: toPence(1000), pmt: toPence(100), annualRate: 0, years: 2 });
    expect(fv).toBe(toPence(1000 + 100 * 24));
  });
});

describe('realValue (§4.4)', () => {
  it('deflates nominal to today money', () => {
    const real = realValue(toPence(10000), 2.8, 10);
    expect(toPounds(real)).toBeCloseTo(10000 / Math.pow(1.028, 10), 0);
  });
});

describe('projectSeries and crossover (§4.4)', () => {
  it('tracks contributed vs growth month by month', () => {
    const pts = projectSeries({
      principal: toPence(1000),
      monthlyContribution: toPence(100),
      annualRatePct: 7,
      months: 12,
    });
    expect(pts).toHaveLength(13); // month 0..12
    const last = pts[pts.length - 1];
    expect(last.contributed).toBe(toPence(1000 + 100 * 12));
    expect(last.balance).toBeGreaterThan(last.contributed); // grew
    expect(last.growth).toBe(last.balance - last.contributed);
  });

  it('steps the rate down on a known expiry (§5.5)', () => {
    const noStep = projectSeries({ principal: toPence(10000), monthlyContribution: 0, annualRatePct: 5, months: 24 });
    const stepped = projectSeries({
      principal: toPence(10000),
      monthlyContribution: 0,
      annualRatePct: 5,
      months: 24,
      rateStep: { afterMonth: 6, newAnnualRatePct: 2.9 },
    });
    // After the rate drops, the stepped series must trail the flat-rate one.
    expect(stepped[24].balance).toBeLessThan(noStep[24].balance);
  });

  it('finds the crossover month where growth exceeds contributions', () => {
    const pts = projectSeries({
      principal: toPence(10000),
      monthlyContribution: toPence(100),
      annualRatePct: 10,
      months: 600,
    });
    const cm = crossoverMonth(pts);
    expect(cm).toBeGreaterThan(0);
    expect(pts[cm!].growth).toBeGreaterThan(pts[cm!].contributed);
  });
});

describe('projectScenarios (§4.4)', () => {
  it('runs pessimistic/expected/optimistic together', () => {
    const res = projectScenarios(
      { principal: toPence(5000), monthlyContribution: toPence(200), months: 120 },
      [
        { key: 'pessimistic', ratePct: 3 },
        { key: 'expected', ratePct: 7 },
        { key: 'optimistic', ratePct: 10 },
      ],
      2.8,
    );
    expect(res).toHaveLength(3);
    expect(res[2].finalNominal).toBeGreaterThan(res[0].finalNominal);
    // Real value is always below nominal for positive inflation.
    expect(res[1].finalReal).toBeLessThan(res[1].finalNominal);
  });
});
