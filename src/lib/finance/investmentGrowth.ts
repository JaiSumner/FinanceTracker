import { Decimal, type Pence } from './money';

/**
 * Investment growth attribution (§4.3).
 *
 * Separates "money I put in" from "actual market movement" for any investment
 * account where the user enters a balance each period — pension, S&S ISA, GIA,
 * crypto. Uses the Modified Dietz method so mid-period contributions don't
 * distort the percentage return.
 *
 * The whole point: a rising balance must never mask a falling market. We always
 * expose contributions and market gain side by side.
 */

export interface PeriodContribution {
  /** Amount added this period (pence). Withdrawals are negative. */
  amount: Pence;
  /**
   * Weighting factor 0..1 = fraction of the period the money was invested for.
   * 0.5 when the date is unknown (assume mid-period). If a date is known, this
   * is the fraction of the period remaining after the contribution date.
   */
  weight: number;
}

export interface GrowthAttribution {
  openingBalance: Pence;
  closingBalance: Pence;
  totalContributions: Pence;
  /** closing − opening − contributions. Positive = market gain. */
  investmentGain: Pence;
  /** Modified Dietz return for the period, as a percentage. */
  returnPct: number;
  /** ((1 + periodReturn)^12 − 1) × 100 — annualised from a monthly return. */
  annualisedPct: number;
  isGain: boolean;
}

/**
 * Compute one period's growth attribution.
 *
 * investmentGain = closing − opening − Σ contributions
 * returnPct = gain / (opening + Σ(contribution × weight)) × 100   (Modified Dietz)
 */
export function attributeGrowth(
  openingBalance: Pence,
  closingBalance: Pence,
  contributions: PeriodContribution[],
  periodsPerYear = 12,
): GrowthAttribution {
  const totalContributions = contributions.reduce((a, c) => a + c.amount, 0);
  const investmentGain = closingBalance - openingBalance - totalContributions;

  const weightedFlows = contributions.reduce(
    (acc, c) => acc.plus(new Decimal(c.amount).times(c.weight)),
    new Decimal(0),
  );
  const denominator = new Decimal(openingBalance).plus(weightedFlows);

  let returnPct = 0;
  if (!denominator.isZero()) {
    returnPct = new Decimal(investmentGain).div(denominator).times(100).toNumber();
  }

  // Annualise the period return (default: treat as a monthly return).
  const periodReturn = returnPct / 100;
  const annualisedPct =
    (Math.pow(1 + periodReturn, periodsPerYear) - 1) * 100;

  return {
    openingBalance,
    closingBalance,
    totalContributions,
    investmentGain,
    returnPct,
    annualisedPct: Number.isFinite(annualisedPct) ? annualisedPct : 0,
    isGain: investmentGain >= 0,
  };
}

/**
 * Weighting factor for a contribution made on `contributionDay` within a period
 * of `daysInPeriod` days. Fraction of the period remaining after the date.
 * Unknown date → 0.5 (mid-period).
 */
export function contributionWeight(
  contributionDay: number | null,
  daysInPeriod: number,
): number {
  if (contributionDay === null || daysInPeriod <= 0) return 0.5;
  const remaining = daysInPeriod - contributionDay;
  return Math.max(0, Math.min(1, remaining / daysInPeriod));
}

export interface CumulativeAttribution {
  totalContributed: Pence;
  totalGain: Pence;
  gainPct: number; // gain / contributed × 100
}

/** Cumulative contributions vs gain since inception (§4.3). */
export function cumulativeAttribution(
  periods: GrowthAttribution[],
): CumulativeAttribution {
  const totalContributed = periods.reduce((a, p) => a + p.totalContributions, 0);
  const totalGain = periods.reduce((a, p) => a + p.investmentGain, 0);
  const gainPct =
    totalContributed !== 0
      ? new Decimal(totalGain).div(totalContributed).times(100).toNumber()
      : 0;
  return { totalContributed, totalGain, gainPct };
}

/**
 * Rolling annualised return over the last `window` periods, chain-linking the
 * period returns and annualising. Used for the 3/6/12-month figures (§4.3).
 */
export function rollingAnnualised(
  periods: GrowthAttribution[],
  window: number,
  periodsPerYear = 12,
): number | null {
  if (periods.length < window) return null;
  const slice = periods.slice(-window);
  const compounded = slice.reduce(
    (acc, p) => acc.times(new Decimal(1).plus(p.returnPct / 100)),
    new Decimal(1),
  );
  // Geometric-mean period return, then annualise.
  const perPeriod = compounded.pow(new Decimal(1).div(window)).minus(1).toNumber();
  return (Math.pow(1 + perPeriod, periodsPerYear) - 1) * 100;
}
