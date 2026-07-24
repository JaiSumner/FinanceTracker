import { clampNonNegative, Decimal, pctOf, roundPence, type Pence } from './money';
import { monthlyInterestOn } from './mortgage';

/**
 * Shared-ownership property equity and staircasing (§4.7).
 *
 * Critical: the mortgage is secured against MY SHARE only, never the full market
 * value. LTV is computed against gross equity (my share), not full value.
 */

export type LeaseModel = 'Pre2021' | 'NewModel2021to2026';

export interface EquityInput {
  currentValuation: Pence;
  ownedSharePct: number;
  mortgageBalance: Pence;
  sellingCostsPct?: number;
}

export interface EquityResult {
  grossEquity: Pence; // my share of the valuation
  netEquity: Pence; // gross − mortgage
  netIfSoldToday: Pence; // net − selling costs on my share
  ltvPct: number; // mortgage / gross equity
  unownedSharePct: number;
}

export function computeEquity(input: EquityInput): EquityResult {
  const grossEquity = pctOf(input.currentValuation, input.ownedSharePct);
  const netEquity = grossEquity - input.mortgageBalance;
  const sellingCosts = new Decimal(input.currentValuation)
    .times(input.ownedSharePct)
    .div(100)
    .times(input.sellingCostsPct ?? 2.5)
    .div(100);
  return {
    grossEquity,
    netEquity,
    netIfSoldToday: roundPence(new Decimal(netEquity).minus(sellingCosts)),
    ltvPct: grossEquity > 0 ? new Decimal(input.mortgageBalance).div(grossEquity).times(100).toNumber() : 0,
    unownedSharePct: clampNonNegative(100 - input.ownedSharePct),
  };
}

export interface EquityDriverSplit {
  totalGrowth: Pence;
  capitalRepaid: Pence; // driven by amortisation
  marketAppreciation: Pence; // driven by revaluation
}

/**
 * Split equity growth over a period into capital repaid (mortgage paydown) vs
 * market appreciation (revaluation of my share) — see how much equity I earned
 * versus how much the market handed me (§4.7 / §4.10).
 */
export function equityDriverSplit(params: {
  openValuation: Pence;
  closeValuation: Pence;
  ownedSharePct: number;
  openMortgageBalance: Pence;
  closeMortgageBalance: Pence;
}): EquityDriverSplit {
  const marketAppreciation =
    pctOf(params.closeValuation, params.ownedSharePct) -
    pctOf(params.openValuation, params.ownedSharePct);
  const capitalRepaid = params.openMortgageBalance - params.closeMortgageBalance;
  return {
    totalGrowth: marketAppreciation + capitalRepaid,
    capitalRepaid,
    marketAppreciation,
  };
}

// ---- Staircasing calculator (§4.7) ----

export interface StaircasingConstraint {
  minIncrementPct: number;
  requiresRicsValuation: boolean;
  note: string;
}

/**
 * Minimum staircasing increment allowed by the lease model.
 * NewModel2021to2026: 1%/yr for the first 15 years (HPI-priced, no RICS) or a
 * minimum 5% otherwise. Pre2021: minimum 10% with an independent RICS valuation.
 */
export function staircasingConstraint(
  leaseModel: LeaseModel,
  yearsSincePurchase: number,
  useAnnualOnePct: boolean,
): StaircasingConstraint {
  if (leaseModel === 'NewModel2021to2026' && useAnnualOnePct && yearsSincePurchase <= 15) {
    return {
      minIncrementPct: 1,
      requiresRicsValuation: false,
      note: '1% per year for the first 15 years, priced off the original cost adjusted by House Price Index (no RICS valuation needed).',
    };
  }
  if (leaseModel === 'NewModel2021to2026') {
    return {
      minIncrementPct: 5,
      requiresRicsValuation: true,
      note: 'Minimum 5% increment (new-model lease), requires a valuation.',
    };
  }
  return {
    minIncrementPct: 10,
    requiresRicsValuation: true,
    note: 'Pre-2021 lease: minimum 10% increment with an independent RICS valuation.',
  };
}

export interface StaircasingInput {
  additionalSharePct: number;
  currentValuation: Pence;
  currentOwnedPct: number;
  monthlyRentOnUnownedShare: Pence;
  /** Fees for the purchase: valuation, legal, SDLT, admin. */
  feesPence: Pence;
  /** Rate at which the extra share would be mortgaged (or cash if 0). */
  additionalMortgageRatePct: number;
  /** How much of the additional share is funded by new mortgage borrowing. */
  additionalMortgageAmount?: Pence;
}

export interface StaircasingResult {
  purchaseCost: Pence; // additional share value
  totalUpfront: Pence; // purchase + fees
  newOwnedPct: number;
  oldUnownedPct: number;
  newUnownedPct: number;
  oldRent: Pence;
  newRent: Pence;
  rentSavedPerMonth: Pence;
  additionalMortgageInterestPerMonth: Pence;
  netMonthlyBenefit: Pence; // rent saved − extra interest
  breakEvenMonths: number | null; // upfront / net monthly benefit
}

export function staircasingCalculator(input: StaircasingInput): StaircasingResult {
  const purchaseCost = pctOf(input.currentValuation, input.additionalSharePct);
  const totalUpfront = purchaseCost + input.feesPence;
  const newOwnedPct = input.currentOwnedPct + input.additionalSharePct;
  const oldUnownedPct = clampNonNegative(100 - input.currentOwnedPct);
  const newUnownedPct = clampNonNegative(100 - newOwnedPct);

  // Rent reduces proportionally with the unowned share.
  const newRent =
    oldUnownedPct > 0
      ? roundPence(
          new Decimal(input.monthlyRentOnUnownedShare).times(newUnownedPct).div(oldUnownedPct),
        )
      : 0;
  const rentSavedPerMonth = input.monthlyRentOnUnownedShare - newRent;

  const mortgageAmount = input.additionalMortgageAmount ?? purchaseCost;
  const additionalMortgageInterestPerMonth = monthlyInterestOn(
    mortgageAmount,
    input.additionalMortgageRatePct,
  );

  const netMonthlyBenefit = rentSavedPerMonth - additionalMortgageInterestPerMonth;
  const breakEvenMonths =
    netMonthlyBenefit > 0
      ? Math.ceil(new Decimal(totalUpfront).div(netMonthlyBenefit).toNumber())
      : null;

  return {
    purchaseCost,
    totalUpfront,
    newOwnedPct,
    oldUnownedPct,
    newUnownedPct,
    oldRent: input.monthlyRentOnUnownedShare,
    newRent,
    rentSavedPerMonth,
    additionalMortgageInterestPerMonth,
    netMonthlyBenefit,
    breakEvenMonths,
  };
}
