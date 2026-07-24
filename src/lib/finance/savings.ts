import { differenceInCalendarDays } from 'date-fns';
import { CONSTANTS } from './constants';
import { applyRate, clampNonNegative, Decimal, roundPence, type Pence } from './money';

/**
 * Savings interest, Personal Savings Allowance, and ISA allowance (§4.5–4.6).
 * Interest inside an ISA/pension is tax-free and must NOT count toward the PSA.
 */

export type TaxpayerBand = 'basic' | 'higher' | 'additional';
export type SavingsTaxRates = { basic: number; higher: number; additional: number };

export function personalSavingsAllowance(band: TaxpayerBand): Pence {
  switch (band) {
    case 'basic':
      return CONSTANTS.psaBasic;
    case 'higher':
      return CONSTANTS.psaHigher;
    case 'additional':
      return CONSTANTS.psaAdditional;
  }
}

export interface SavingsTaxResult {
  taxableInterest: Pence;
  psa: Pence;
  interestWithinPsa: Pence;
  interestAbovePsa: Pence;
  taxDue: Pence;
  effectiveRatePct: number;
}

/**
 * Tax on savings interest from NON-wrapped accounts. The first PSA of interest
 * is tax-free; the rest is taxed at the taxpayer's marginal savings rate.
 * `useAnnouncedRates` toggles the announced 22/42/47 increase — verify the
 * effective date against GOV.UK (§4.5).
 */
export function taxOnSavingsInterest(params: {
  taxableInterest: Pence;
  band: TaxpayerBand;
  useAnnouncedRates?: boolean;
  rates?: SavingsTaxRates;
}): SavingsTaxResult {
  const { taxableInterest, band } = params;
  const rates =
    params.rates ??
    (params.useAnnouncedRates
      ? CONSTANTS.savingsTaxRatesAnnounced
      : CONSTANTS.savingsTaxRatesCurrent);
  const psa = personalSavingsAllowance(band);
  const interestWithinPsa = Math.min(taxableInterest, psa);
  const interestAbovePsa = clampNonNegative(taxableInterest - psa);
  const taxDue = applyRate(interestAbovePsa, rates[band]);
  return {
    taxableInterest,
    psa,
    interestWithinPsa,
    interestAbovePsa,
    taxDue,
    effectiveRatePct:
      taxableInterest > 0
        ? new Decimal(taxDue).div(taxableInterest).times(100).toNumber()
        : 0,
  };
}

/**
 * Interest earned on a balance over a number of days, using AER as the
 * effective annual rate: interest = balance × ((1+aer)^(days/365) − 1).
 */
export function interestOverDays(balance: Pence, aerPct: number, days: number): Pence {
  const aer = new Decimal(aerPct).div(100);
  const factor = aer.plus(1).pow(days / 365).minus(1);
  return roundPence(new Decimal(balance).times(factor));
}

/** Full-tax-year interest for a balance held at a constant AER. */
export function annualInterest(balance: Pence, aerPct: number, leapYear = false): Pence {
  return interestOverDays(balance, aerPct, leapYear ? 366 : 365);
}

export interface PsaProjection {
  projectedTaxableInterest: Pence;
  psa: Pence;
  headroom: Pence;
  pctOfPsaUsed: number;
  approaching: boolean; // ≥ 80% of PSA used
  exceeds: boolean;
}

/** Project taxable interest across non-wrapped accounts and warn near the PSA. */
export function projectPsaUsage(
  nonWrappedInterest: Pence[],
  band: TaxpayerBand,
  approachThreshold = 0.8,
): PsaProjection {
  const projected = nonWrappedInterest.reduce((a, b) => a + b, 0);
  const psa = personalSavingsAllowance(band);
  const pctOfPsaUsed = psa > 0 ? new Decimal(projected).div(psa).times(100).toNumber() : Infinity;
  return {
    projectedTaxableInterest: projected,
    psa,
    headroom: clampNonNegative(psa - projected),
    pctOfPsaUsed,
    approaching: psa > 0 && projected >= psa * approachThreshold && projected <= psa,
    exceeds: projected > psa,
  };
}

// ---- ISA allowance tracking (§4.6) ----

export interface IsaAllowanceStatus {
  allowance: Pence;
  used: Pence;
  remaining: Pence;
  pctUsed: number;
  daysRemaining: number;
  /** Unused allowance permanently lost when the tax year closes. */
  willPermanentlyLose: Pence;
}

/** The 5 April tax-year end on or after `date`. */
export function taxYearEnd(date: Date): Date {
  const year = date.getFullYear();
  const boundary = new Date(year, CONSTANTS.taxYearStartMonth - 1, CONSTANTS.taxYearStartDay);
  // Tax year runs 6 Apr → 5 Apr. End is 5 Apr of the following calendar year if
  // we're already past 6 Apr, else 5 Apr this year.
  const end =
    date >= boundary
      ? new Date(year + 1, CONSTANTS.taxYearStartMonth - 1, CONSTANTS.taxYearStartDay - 1)
      : new Date(year, CONSTANTS.taxYearStartMonth - 1, CONSTANTS.taxYearStartDay - 1);
  return end;
}

export function isaAllowanceStatus(params: {
  subscribedThisYear: Pence;
  allowance?: Pence;
  today: Date;
}): IsaAllowanceStatus {
  const allowance = params.allowance ?? CONSTANTS.isaAllowance;
  const used = clampNonNegative(params.subscribedThisYear);
  const remaining = clampNonNegative(allowance - used);
  return {
    allowance,
    used,
    remaining,
    pctUsed: allowance > 0 ? new Decimal(used).div(allowance).times(100).toNumber() : 0,
    daysRemaining: Math.max(0, differenceInCalendarDays(taxYearEnd(params.today), params.today)),
    willPermanentlyLose: remaining,
  };
}

export interface LisaStatus extends IsaAllowanceStatus {
  bonusEarned: Pence; // 25% government bonus on subscriptions
  maxBonusRemaining: Pence;
}

export function lisaStatus(params: {
  subscribedThisYear: Pence;
  today: Date;
}): LisaStatus {
  const base = isaAllowanceStatus({
    subscribedThisYear: params.subscribedThisYear,
    allowance: CONSTANTS.lisaAnnualLimit,
    today: params.today,
  });
  return {
    ...base,
    bonusEarned: applyRate(base.used, CONSTANTS.lisaBonusRate),
    maxBonusRemaining: applyRate(base.remaining, CONSTANTS.lisaBonusRate),
  };
}
