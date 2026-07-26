import { applyRate, clampNonNegative, Decimal, roundPence } from './money';
import type { Pence } from '@/types';

/**
 * The entire calculation engine. Small on purpose. Pure functions, fully tested.
 * Everything the four screens need and nothing they don't.
 */

// --- UK 2026/27 figures needed for the salary breakdown (net-pay arrangement) ---
// Not user-configurable here by design — this app is not a tax engine. It only
// needs to turn gross into net for the Map's top section.
const PERSONAL_ALLOWANCE = 12_570_00;
const PA_TAPER_THRESHOLD = 100_000_00;
const BASIC_LIMIT = 37_700_00; // width of the 20% band above the allowance
const ADDITIONAL_THRESHOLD = 125_140_00; // 45% above this (on total income)
const NI_PT = 12_570_00;
const NI_UEL = 50_270_00;

export interface NetPay {
  grossMonthly: Pence;
  pensionEmployeeMonthly: Pence;
  pensionEmployerMonthly: Pence;
  pensionTotalMonthly: Pence;
  incomeTaxMonthly: Pence;
  niMonthly: Pence;
  taxNiMonthly: Pence;
  netMonthly: Pence;
}

/**
 * Net take-home under a NET PAY pension arrangement: the employee contribution
 * comes out of gross before income tax (reducing taxable pay) but NI is still
 * charged on the full gross. England bands.
 */
export function computeNetPay(
  grossAnnual: Pence,
  employeePct: number,
  employerPct: number,
): NetPay {
  const pensionEmployee = applyRate(grossAnnual, employeePct);
  const pensionEmployer = applyRate(grossAnnual, employerPct);
  const taxable = grossAnnual - pensionEmployee;

  // Personal allowance (with the £1-per-£2 taper above £100k).
  let pa = PERSONAL_ALLOWANCE;
  if (taxable > PA_TAPER_THRESHOLD) {
    pa = clampNonNegative(PERSONAL_ALLOWANCE - roundPence((taxable - PA_TAPER_THRESHOLD) / 2));
  }
  const paShift = PERSONAL_ALLOWANCE - pa; // shifts the additional-rate boundary
  const taxableIncome = clampNonNegative(taxable - pa);

  // Bands measured on taxable income (above the allowance).
  const higherUpper = ADDITIONAL_THRESHOLD - PERSONAL_ALLOWANCE + paShift; // 112,570 at full PA
  const basic = Math.min(taxableIncome, BASIC_LIMIT);
  const higher = clampNonNegative(Math.min(taxableIncome, higherUpper) - BASIC_LIMIT);
  const additional = clampNonNegative(taxableIncome - higherUpper);
  const incomeTax = applyRate(basic, 0.2) + applyRate(higher, 0.4) + applyRate(additional, 0.45);

  // Employee NI on full gross (net pay pension does not reduce it).
  const niMain = clampNonNegative(Math.min(grossAnnual, NI_UEL) - NI_PT);
  const niUpper = clampNonNegative(grossAnnual - NI_UEL);
  const ni = applyRate(niMain, 0.08) + applyRate(niUpper, 0.02);

  const netAnnual = grossAnnual - pensionEmployee - incomeTax - ni;
  return {
    grossMonthly: roundPence(grossAnnual / 12),
    pensionEmployeeMonthly: roundPence(pensionEmployee / 12),
    pensionEmployerMonthly: roundPence(pensionEmployer / 12),
    pensionTotalMonthly: roundPence((pensionEmployee + pensionEmployer) / 12),
    incomeTaxMonthly: roundPence(incomeTax / 12),
    niMonthly: roundPence(ni / 12),
    taxNiMonthly: roundPence((incomeTax + ni) / 12),
    netMonthly: roundPence(netAnnual / 12),
  };
}

// --- Compound projection (§4 Future screen) ---

export interface ProjectionPoint {
  month: number;
  balance: Pence;
  contributed: Pence; // principal + Σ contributions
  growth: Pence; // balance − contributed
}

export interface SeriesInput {
  principal: Pence;
  monthlyContribution: Pence;
  annualRatePct: number;
  months: number;
  /** Step the rate down on a known expiry, e.g. a boosted saver reverting. */
  rateStep?: { afterMonth: number; newAnnualRatePct: number };
}

/** Month-by-month projection (monthly compounding), contributions at period end. */
export function projectSeries(input: SeriesInput): ProjectionPoint[] {
  const points: ProjectionPoint[] = [
    { month: 0, balance: input.principal, contributed: input.principal, growth: 0 },
  ];
  let balance = new Decimal(input.principal);
  let contributed = new Decimal(input.principal);
  for (let m = 1; m <= input.months; m++) {
    const ratePct =
      input.rateStep && m > input.rateStep.afterMonth
        ? input.rateStep.newAnnualRatePct
        : input.annualRatePct;
    const monthlyRate = new Decimal(ratePct).div(100).div(12);
    balance = balance.times(monthlyRate.plus(1)).plus(input.monthlyContribution);
    contributed = contributed.plus(input.monthlyContribution);
    const bal = roundPence(balance);
    const c = roundPence(contributed);
    points.push({ month: m, balance: bal, contributed: c, growth: bal - c });
  }
  return points;
}

/** Closed-form future value (used to sanity-check projectSeries in tests). */
export function futureValue(principal: Pence, monthly: Pence, annualRatePct: number, months: number): Pence {
  const i = new Decimal(annualRatePct).div(100).div(12);
  if (i.isZero()) return roundPence(new Decimal(principal).plus(new Decimal(monthly).times(months)));
  const growth = i.plus(1).pow(months);
  const fvPrincipal = new Decimal(principal).times(growth);
  const fvAnnuity = new Decimal(monthly).times(growth.minus(1).div(i));
  return roundPence(fvPrincipal.plus(fvAnnuity));
}

/** Deflate a nominal amount to today's money. */
export function realValue(nominal: Pence, inflationPct: number, years: number): Pence {
  const factor = new Decimal(1).plus(inflationPct / 100).pow(years);
  return roundPence(new Decimal(nominal).div(factor));
}

/** Month at which cumulative growth first overtakes what was contributed. */
export function crossoverMonth(points: ProjectionPoint[]): number | null {
  for (const p of points) if (p.month > 0 && p.growth > p.contributed) return p.month;
  return null;
}

// --- Net worth (§Accounts) ---

export interface NetWorthFilters {
  includePension: boolean;
  includeProperty: boolean;
  liquidOnly: boolean;
}

export interface NetWorthAccountLike {
  balance: Pence;
  includeInNetWorth: boolean;
  isPension: boolean;
  isProperty: boolean;
  isLiquid: boolean;
  archived: boolean;
}

export function computeNetWorth(accounts: NetWorthAccountLike[], filters: NetWorthFilters): Pence {
  let total = 0;
  for (const a of accounts) {
    if (a.archived || !a.includeInNetWorth) continue;
    if (a.isPension && !filters.includePension) continue;
    if (a.isProperty && !filters.includeProperty) continue;
    if (filters.liquidOnly && !a.isLiquid) continue;
    total += a.balance;
  }
  return total;
}

// --- Plan vs actual variance (§the one bit of complexity worth keeping) ---

export interface Variance {
  plan: Pence;
  actual: Pence;
  diff: Pence; // actual − plan
  pct: number; // diff as % of plan
  over: boolean; // actual exceeds plan
}

export function variance(plan: Pence, actual: Pence): Variance {
  const diff = actual - plan;
  return {
    plan,
    actual,
    diff,
    pct: plan !== 0 ? new Decimal(diff).div(Math.abs(plan)).times(100).toNumber() : 0,
    over: actual > plan,
  };
}

/** Rolling average of the last `window` values (ignores missing months). */
export function rollingAverage(values: Pence[], window = 3): Pence {
  if (values.length === 0) return 0;
  const slice = values.slice(-window);
  return roundPence(slice.reduce((a, b) => a + b, 0) / slice.length);
}
