import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  checkAnnualAllowance,
  computePayslip,
  computeStudentLoan,
} from './payslip';

describe('computePayslip — real payslip validation (§4.2)', () => {
  it('£41,200 gross, 8% net-pay pension, no student loan → £2,545.57/month (±£5)', () => {
    const result = computePayslip({
      grossAnnualSalary: toPence(41200),
      pensionScheme: 'NetPay',
      employeeContributionPct: 0.08,
      employerContributionPct: 0.15,
      studentLoanPlan: 'None',
      region: 'EnglandWalesNI',
    });
    // Real payslip target was £2,545.57 (actual July payslip £2,547.21).
    expect(result.netMonthly).toBeGreaterThanOrEqual(toPence(2545.57) - 500);
    expect(result.netMonthly).toBeLessThanOrEqual(toPence(2547.21) + 500);
    // Spot-check the exact expected value.
    expect(result.netMonthly).toBe(toPence(2545.57));
  });

  it('employee contributes £274.67/month and employer £515/month', () => {
    const r = computePayslip({
      grossAnnualSalary: toPence(41200),
      pensionScheme: 'NetPay',
      employeeContributionPct: 0.08,
      employerContributionPct: 0.15,
    });
    expect(Math.round(toPounds(r.employeePensionContribution) / 12 * 100) / 100).toBeCloseTo(274.67, 2);
    expect(toPounds(r.employerPensionContribution) / 12).toBeCloseTo(515, 1);
    expect(toPounds(r.totalPensionIntoPot) / 12).toBeCloseTo(789.67, 1);
  });

  it('net pay reduces taxable pay but NOT NI', () => {
    const r = computePayslip({
      grossAnnualSalary: toPence(41200),
      pensionScheme: 'NetPay',
      employeeContributionPct: 0.08,
    });
    expect(r.taxablePay).toBe(toPence(41200) - toPence(3296)); // reduced
    expect(r.niableEarnings).toBe(toPence(41200)); // NI on full gross
  });
});

describe('computePayslip — the three schemes differ correctly (§4.2)', () => {
  const base = {
    grossAnnualSalary: toPence(41200),
    employeeContributionPct: 0.08,
    employerContributionPct: 0.15,
  } as const;

  it('salary sacrifice reduces BOTH tax and NI → higher take-home than net pay', () => {
    const netPay = computePayslip({ ...base, pensionScheme: 'NetPay' });
    const salSac = computePayslip({ ...base, pensionScheme: 'SalarySacrifice' });
    // Salary sacrifice saves employee NI on the contribution, so net pay is higher.
    expect(salSac.netMonthly).toBeGreaterThan(netPay.netMonthly);
    expect(salSac.niableEarnings).toBe(toPence(41200) - toPence(3296));
  });

  it('relief at source: full gross taxed, 80% of contribution leaves net pay', () => {
    const ras = computePayslip({ ...base, pensionScheme: 'ReliefAtSource' });
    expect(ras.taxablePay).toBe(toPence(41200));
    expect(ras.niableEarnings).toBe(toPence(41200));
    expect(ras.pensionFromNetPay).toBe(Math.round(toPence(3296) * 0.8));
  });
});

describe('computeStudentLoan', () => {
  it('is zero below the threshold', () => {
    expect(computeStudentLoan(toPence(20000), 'Plan2')).toBe(0);
  });
  it('Plan 2 charges 9% above the threshold', () => {
    const loan = computeStudentLoan(toPence(41200), 'Plan2');
    expect(toPounds(loan)).toBeCloseTo((41200 - 28470) * 0.09, 0);
  });
  it('None always returns zero', () => {
    expect(computeStudentLoan(toPence(100000), 'None')).toBe(0);
  });
});

describe('checkAnnualAllowance (§4.2)', () => {
  it('flags exceeding £60k without carry-forward', () => {
    const r = checkAnnualAllowance({ thisYearContribution: toPence(70000) });
    expect(r.exceeds).toBe(true);
    expect(r.excess).toBe(toPence(10000));
  });
  it('uses up to 3 years of carry-forward', () => {
    const r = checkAnnualAllowance({
      thisYearContribution: toPence(80000),
      priorYearsUnused: [toPence(15000), toPence(10000), toPence(5000), toPence(9999)],
    });
    // 60k + 30k carry = 90k available.
    expect(r.availableAllowance).toBe(toPence(90000));
    expect(r.exceeds).toBe(false);
  });
  it('caps allowance at 100% of relevant earnings when lower', () => {
    const r = checkAnnualAllowance({
      thisYearContribution: toPence(40000),
      relevantEarnings: toPence(35000),
    });
    expect(r.availableAllowance).toBe(toPence(35000));
    expect(r.exceeds).toBe(true);
  });
});
