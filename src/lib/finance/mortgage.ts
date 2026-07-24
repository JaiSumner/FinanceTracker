import { CONSTANTS } from './constants';
import { applyRate, clampNonNegative, Decimal, roundPence, type Pence } from './money';

/**
 * Mortgage amortisation (§4.8).
 * M = P[r(1+r)^n] / [(1+r)^n − 1], r = monthly rate, n = number of payments.
 */

export function monthlyPayment(
  principal: Pence,
  annualRatePct: number,
  termMonths: number,
): Pence {
  if (termMonths <= 0) return principal;
  const r = new Decimal(annualRatePct).div(100).div(12);
  if (r.isZero()) return roundPence(new Decimal(principal).div(termMonths));
  const factor = r.plus(1).pow(termMonths);
  return roundPence(new Decimal(principal).times(r).times(factor).div(factor.minus(1)));
}

export interface AmortisationRow {
  month: number; // 1-based
  payment: Pence;
  interest: Pence;
  capital: Pence;
  balance: Pence;
}

export interface AmortisationInput {
  principal: Pence;
  annualRatePct: number;
  termMonths: number;
  /** Optional fixed overpayment applied every month. */
  monthlyOverpayment?: Pence;
  /** Optional rate change (fix ending → SVR) after N months. */
  rateStep?: { afterMonth: number; newAnnualRatePct: number };
}

/** Full amortisation schedule; each payment splits into interest and capital. */
export function amortisationSchedule(input: AmortisationInput): AmortisationRow[] {
  const { principal, annualRatePct, termMonths } = input;
  const basePayment = monthlyPayment(principal, annualRatePct, termMonths);
  const rows: AmortisationRow[] = [];
  let balance = principal;

  for (let m = 1; m <= termMonths && balance > 0; m++) {
    const activeRatePct =
      input.rateStep && m > input.rateStep.afterMonth
        ? input.rateStep.newAnnualRatePct
        : annualRatePct;
    const monthlyRate = new Decimal(activeRatePct).div(100).div(12);
    // If the rate stepped, recompute the payment over the remaining term.
    const payment =
      input.rateStep && m > input.rateStep.afterMonth
        ? monthlyPayment(balance, activeRatePct, termMonths - m + 1)
        : basePayment;

    const interest = roundPence(monthlyRate.times(balance));
    let capital = payment - interest + (input.monthlyOverpayment ?? 0);
    // Clear any rounding residual on the final scheduled payment, and never
    // overpay the outstanding balance — a real lender adjusts the last payment.
    if (capital > balance || m === termMonths) capital = balance;
    const actualPayment = interest + capital;
    balance = clampNonNegative(balance - capital);
    rows.push({ month: m, payment: actualPayment, interest, capital, balance });
  }
  return rows;
}

export interface OverpaymentResult {
  baselineMonths: number;
  baselineTotalInterest: Pence;
  overpaidMonths: number;
  overpaidTotalInterest: Pence;
  interestSaved: Pence;
  monthsSaved: number;
}

/** Interest saved and months shaved by a regular overpayment (§4.8). */
export function overpaymentImpact(params: {
  principal: Pence;
  annualRatePct: number;
  termMonths: number;
  monthlyOverpayment: Pence;
}): OverpaymentResult {
  const baseline = amortisationSchedule({
    principal: params.principal,
    annualRatePct: params.annualRatePct,
    termMonths: params.termMonths,
  });
  const overpaid = amortisationSchedule({
    principal: params.principal,
    annualRatePct: params.annualRatePct,
    termMonths: params.termMonths,
    monthlyOverpayment: params.monthlyOverpayment,
  });
  const sumInterest = (rows: AmortisationRow[]) => rows.reduce((a, r) => a + r.interest, 0);
  const baselineInterest = sumInterest(baseline);
  const overpaidInterest = sumInterest(overpaid);
  return {
    baselineMonths: baseline.length,
    baselineTotalInterest: baselineInterest,
    overpaidMonths: overpaid.length,
    overpaidTotalInterest: overpaidInterest,
    interestSaved: clampNonNegative(baselineInterest - overpaidInterest),
    monthsSaved: baseline.length - overpaid.length,
  };
}

export interface OverpaymentAllowance {
  allowancePence: Pence;
  usedPence: Pence;
  remainingPence: Pence;
  wouldExceed: boolean;
  estimatedErcPence: Pence;
}

/** Annual overpayment allowance (default 10%) and ERC risk (§4.8). */
export function overpaymentAllowance(params: {
  balance: Pence;
  allowancePctPerYear?: number;
  overpaidThisYear: Pence;
  proposedOverpayment: Pence;
  earlyRepaymentChargePct?: number;
}): OverpaymentAllowance {
  const allowancePence = applyRate(
    params.balance,
    (params.allowancePctPerYear ?? 10) / 100,
  );
  const usedPence = params.overpaidThisYear;
  const remainingPence = clampNonNegative(allowancePence - usedPence);
  const excess = clampNonNegative(usedPence + params.proposedOverpayment - allowancePence);
  return {
    allowancePence,
    usedPence,
    remainingPence,
    wouldExceed: excess > 0,
    estimatedErcPence: applyRate(excess, (params.earlyRepaymentChargePct ?? 0) / 100),
  };
}

export interface RateRevertImpact {
  currentPayment: Pence;
  revertPayment: Pence;
  monthlyIncrease: Pence;
  annualIncrease: Pence;
}

/** Projected payment change when a fix reverts to SVR (§4.8). */
export function rateRevertImpact(params: {
  balance: Pence;
  currentRatePct: number;
  revertRatePct: number;
  termMonthsRemaining: number;
}): RateRevertImpact {
  const currentPayment = monthlyPayment(
    params.balance,
    params.currentRatePct,
    params.termMonthsRemaining,
  );
  const revertPayment = monthlyPayment(
    params.balance,
    params.revertRatePct,
    params.termMonthsRemaining,
  );
  const monthlyIncrease = revertPayment - currentPayment;
  return {
    currentPayment,
    revertPayment,
    monthlyIncrease,
    annualIncrease: monthlyIncrease * 12,
  };
}

/** Simple monthly interest at a given rate — used by the staircasing model. */
export function monthlyInterestOn(balance: Pence, annualRatePct: number): Pence {
  return roundPence(new Decimal(balance).times(annualRatePct).div(100).div(12));
}

export const DEFAULT_OVERPAYMENT_ALLOWANCE_PCT = 10;
export const BOE_BASE_RATE = CONSTANTS.baseRate;
