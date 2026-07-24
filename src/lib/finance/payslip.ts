import { CONSTANTS, type TaxRegion } from './constants';
import {
  computeEmployeeNI,
  computeEmployerNI,
  computeIncomeTax,
  type IncomeTaxBreakdown,
} from './tax';
import { applyRate, clampNonNegative, roundPence, type Pence } from './money';

/**
 * Take-home pay engine (§4.2).
 *
 * Implements the three pension schemes that are so commonly got wrong:
 *  - Net pay arrangement: contribution from gross before income tax; reduces
 *    taxable pay but NOT NI.
 *  - Relief at source: contribution from net pay, provider reclaims 20%.
 *  - Salary sacrifice: gross is contractually reduced; cuts BOTH tax and NI.
 *
 * Validated against a real payslip: £41,200 gross, 8% employee under a net pay
 * arrangement, no student loan → £2,545.57 net/month (see payslip.test.ts).
 */

export type PensionScheme = 'NetPay' | 'ReliefAtSource' | 'SalarySacrifice' | 'None';

export type StudentLoanPlan =
  | 'None'
  | 'Plan1'
  | 'Plan2'
  | 'Plan4'
  | 'Plan5'
  | 'Postgrad';

/**
 * Student loan thresholds & rates for 2026/27 (annual, pence).
 * ⚠️ Verify against GOV.UK each April — thresholds are uprated annually.
 */
export const STUDENT_LOAN: Record<
  Exclude<StudentLoanPlan, 'None'>,
  { threshold: Pence; rate: number }
> = {
  Plan1: { threshold: 26_065_00, rate: 0.09 },
  Plan2: { threshold: 28_470_00, rate: 0.09 },
  Plan4: { threshold: 32_745_00, rate: 0.09 },
  Plan5: { threshold: 25_000_00, rate: 0.09 },
  Postgrad: { threshold: 21_000_00, rate: 0.06 },
};

export function computeStudentLoan(
  earnings: Pence,
  plan: StudentLoanPlan,
): Pence {
  if (plan === 'None') return 0;
  const { threshold, rate } = STUDENT_LOAN[plan];
  return applyRate(clampNonNegative(earnings - threshold), rate);
}

export interface PayslipInput {
  grossAnnualSalary: Pence;
  pensionScheme: PensionScheme;
  /** Employee contribution as a fraction of gross (0.08 = 8%). */
  employeeContributionPct: number;
  /** Employer contribution as a fraction of gross (0.15 = 15%). */
  employerContributionPct?: number;
  studentLoanPlan?: StudentLoanPlan;
  region?: TaxRegion;
}

export interface PayslipResult {
  grossAnnual: Pence;
  grossMonthly: Pence;
  taxablePay: Pence;
  niableEarnings: Pence;
  incomeTax: IncomeTaxBreakdown;
  employeeNI: Pence;
  studentLoan: Pence;
  /** Gross pension contribution the employee makes (before any relief). */
  employeePensionContribution: Pence;
  /** Amount actually leaving the employee's net pay for pension. */
  pensionFromNetPay: Pence;
  employerPensionContribution: Pence;
  totalPensionIntoPot: Pence;
  netAnnual: Pence;
  netMonthly: Pence;
  employerNI: Pence;
  /** Total cost to employer: gross (or reduced) + employer NI + employer pension. */
  totalEmploymentCost: Pence;
}

export function computePayslip(input: PayslipInput): PayslipResult {
  const {
    grossAnnualSalary: gross,
    pensionScheme,
    employeeContributionPct,
    employerContributionPct = 0,
    studentLoanPlan = 'None',
    region = 'EnglandWalesNI',
  } = input;

  const grossContribution = applyRate(gross, employeeContributionPct);
  const employerPensionContribution = applyRate(gross, employerContributionPct);

  let taxablePay: Pence;
  let niableEarnings: Pence;
  let pensionFromNetPay: Pence;
  let employerNiBase: Pence;
  // Pay that actually reaches the employee before income-tax/NI/SL deductions.
  // Under net pay and salary sacrifice the contribution never lands in take-home
  // (it leaves gross); under RAS it lands then 80% leaves via pensionFromNetPay.
  let takeHomeStartPay: Pence;

  switch (pensionScheme) {
    case 'NetPay':
      // Deducted from gross before income tax; NI still on full gross.
      taxablePay = gross - grossContribution;
      niableEarnings = gross;
      pensionFromNetPay = 0;
      employerNiBase = gross;
      takeHomeStartPay = gross - grossContribution;
      break;
    case 'SalarySacrifice': {
      // Gross contractually reduced — cuts both tax and NI.
      const reducedGross = gross - grossContribution;
      taxablePay = reducedGross;
      niableEarnings = reducedGross;
      pensionFromNetPay = 0;
      employerNiBase = reducedGross;
      takeHomeStartPay = reducedGross;
      break;
    }
    case 'ReliefAtSource':
      // Taken from net pay; employee pays 80%, provider reclaims 20%.
      taxablePay = gross;
      niableEarnings = gross;
      pensionFromNetPay = roundPence(grossContribution * 0.8);
      employerNiBase = gross;
      takeHomeStartPay = gross;
      break;
    case 'None':
    default:
      taxablePay = gross;
      niableEarnings = gross;
      pensionFromNetPay = 0;
      employerNiBase = gross;
      takeHomeStartPay = gross;
      break;
  }

  const incomeTax = computeIncomeTax(taxablePay, { region });
  const employeeNI = computeEmployeeNI(niableEarnings);
  // Student loan is assessed on gross earnings (pre-tax, before net-pay relief).
  const studentLoan = computeStudentLoan(gross, studentLoanPlan);

  const netAnnual =
    takeHomeStartPay - incomeTax.total - employeeNI - studentLoan - pensionFromNetPay;

  const netMonthly = roundPence(netAnnual / 12);
  const employerNI = computeEmployerNI(employerNiBase);

  const employeePensionContribution =
    pensionScheme === 'None' ? 0 : grossContribution;

  return {
    grossAnnual: gross,
    grossMonthly: roundPence(gross / 12),
    taxablePay,
    niableEarnings,
    incomeTax,
    employeeNI,
    studentLoan,
    employeePensionContribution,
    pensionFromNetPay,
    employerPensionContribution,
    totalPensionIntoPot: employeePensionContribution + employerPensionContribution,
    netAnnual,
    netMonthly,
    employerNI,
    totalEmploymentCost: employerNiBase + employerNI + employerPensionContribution,
  };
}

/**
 * Pension annual allowance check with 3-year carry-forward (§4.2).
 * Returns unused allowance and whether the contribution exceeds it.
 */
export function checkAnnualAllowance(params: {
  thisYearContribution: Pence;
  annualAllowance?: Pence;
  /** Unused allowance from the previous up-to-3 years, most-recent-first. */
  priorYearsUnused?: Pence[];
  relevantEarnings?: Pence;
}): { availableAllowance: Pence; excess: Pence; exceeds: boolean } {
  const aa = params.annualAllowance ?? CONSTANTS.pensionAnnualAllowance;
  // Capped at 100% of relevant UK earnings if lower.
  const effectiveAa =
    params.relevantEarnings !== undefined
      ? Math.min(aa, params.relevantEarnings)
      : aa;
  const carry = (params.priorYearsUnused ?? [])
    .slice(0, CONSTANTS.pensionCarryForwardYears)
    .reduce((a, b) => a + clampNonNegative(b), 0);
  const availableAllowance = effectiveAa + carry;
  const excess = clampNonNegative(params.thisYearContribution - availableAllowance);
  return { availableAllowance, excess, exceeds: excess > 0 };
}
