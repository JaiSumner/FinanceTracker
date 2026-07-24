import { CONSTANTS } from './constants';
import { Decimal, roundPence, type Pence } from './money';

/**
 * FIRE and long-range modelling (§4.12).
 */

/** FIRE number = annual essential spend × (100 / SWR). */
export function fireNumber(annualEssentialSpend: Pence, swrPct = 3.5): Pence {
  if (swrPct <= 0) return Infinity;
  return roundPence(new Decimal(annualEssentialSpend).times(100).div(swrPct));
}

/**
 * Coast FIRE: the amount needed TODAY that, with zero further contributions,
 * compounds to the FIRE number by the target age.
 * coast = fireNumber / (1 + r)^years
 */
export function coastFireNumber(params: {
  fireNumber: Pence;
  realReturnPct: number;
  years: number;
}): Pence {
  const factor = new Decimal(1).plus(params.realReturnPct / 100).pow(params.years);
  return roundPence(new Decimal(params.fireNumber).div(factor));
}

export interface BridgeResult {
  yearsInBridge: number;
  bridgeTargetPence: Pence; // pot needed to fund the gap before pension access
  onTrackForBridge: boolean;
  shortfallPence: Pence;
}

/**
 * Bridge-period modelling (§4.12). Targeting FI at 40 but no pension until 57
 * means an accessible ISA/GIA pot must fund the 17-year gap on its own.
 */
export function bridgePeriod(params: {
  fireAge: number;
  pensionAccessAge: number;
  annualSpend: Pence;
  currentAccessiblePot: Pence;
  /** Real return earned on the pot during drawdown (default 0 = conservative). */
  drawdownRealReturnPct?: number;
}): BridgeResult {
  const yearsInBridge = Math.max(0, params.pensionAccessAge - params.fireAge);
  const r = (params.drawdownRealReturnPct ?? 0) / 100;
  // Present value of an annuity of annualSpend for yearsInBridge at real rate r.
  let bridgeTarget: Decimal;
  if (r === 0) {
    bridgeTarget = new Decimal(params.annualSpend).times(yearsInBridge);
  } else {
    const factor = new Decimal(1).minus(new Decimal(1).plus(r).pow(-yearsInBridge)).div(r);
    bridgeTarget = new Decimal(params.annualSpend).times(factor);
  }
  const bridgeTargetPence = roundPence(bridgeTarget);
  const shortfall = bridgeTargetPence - params.currentAccessiblePot;
  return {
    yearsInBridge,
    bridgeTargetPence,
    onTrackForBridge: shortfall <= 0,
    shortfallPence: Math.max(0, shortfall),
  };
}

export interface YearsToFiResult {
  reachable: boolean;
  years: number | null;
  months: number | null;
}

/**
 * Years to financial independence, projected from an ACTUAL monthly savings
 * amount and current pot, compounding monthly at a real return. Updates live
 * rather than from an assumption (§4.12).
 */
export function yearsToFi(params: {
  currentPot: Pence;
  monthlySavings: Pence;
  targetPence: Pence;
  realReturnPct: number;
  maxYears?: number;
}): YearsToFiResult {
  const maxMonths = (params.maxYears ?? 80) * 12;
  const monthlyRate = params.realReturnPct / 100 / 12;
  let balance = new Decimal(params.currentPot);
  if (balance.gte(params.targetPence)) return { reachable: true, years: 0, months: 0 };
  if (params.monthlySavings <= 0 && monthlyRate <= 0) {
    return { reachable: false, years: null, months: null };
  }
  for (let m = 1; m <= maxMonths; m++) {
    balance = balance.times(1 + monthlyRate).plus(params.monthlySavings);
    if (balance.gte(params.targetPence)) {
      return { reachable: true, years: Math.floor(m / 12), months: m % 12 };
    }
  }
  return { reachable: false, years: null, months: null };
}

/** Sandbox "what if" — recompute FI date from adjusted inputs (§4.12). */
export function whatIfFi(params: {
  currentPot: Pence;
  monthlyIncome: Pence;
  monthlySpend: Pence;
  annualEssentialSpend: Pence;
  investmentReturnPct: number;
  swrPct?: number;
  inflationPct?: number;
}): { fireNumber: Pence; monthlySavings: Pence; result: YearsToFiResult } {
  const swr = params.swrPct ?? 3.5;
  const inflation = params.inflationPct ?? CONSTANTS.cpiInflationPct;
  const realReturn = params.investmentReturnPct - inflation;
  const monthlySavings = Math.max(0, params.monthlyIncome - params.monthlySpend);
  const target = fireNumber(params.annualEssentialSpend, swr);
  return {
    fireNumber: target,
    monthlySavings,
    result: yearsToFi({
      currentPot: params.currentPot,
      monthlySavings,
      targetPence: target,
      realReturnPct: realReturn,
    }),
  };
}
