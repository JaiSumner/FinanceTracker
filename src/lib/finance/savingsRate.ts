import { differenceInCalendarDays } from 'date-fns';
import { Decimal, type Pence } from './money';

/**
 * The honest savings rate (§4.11).
 *
 * trueSavingsRate = (netWorthChange excluding market growth) / totalNetIncome × 100
 *
 * A transfer into savings that gets pulled back out next week is not saving.
 * We also detect "round trips": money into a savings account where >50% returns
 * to a current account within 45 days.
 */

export interface SavingsRateResult {
  trueSavingsRatePct: number;
  naiveSavingsRatePct: number;
  netWorthChangeExMarket: Pence;
  amountTransferredToSavings: Pence;
  totalNetIncome: Pence;
  /** How misleading the naive number is, in percentage points. */
  differencePts: number;
}

export function computeSavingsRate(params: {
  netWorthChange: Pence;
  marketGrowth: Pence;
  amountTransferredToSavings: Pence;
  totalNetIncome: Pence;
}): SavingsRateResult {
  const netWorthChangeExMarket = params.netWorthChange - params.marketGrowth;
  const income = params.totalNetIncome;
  const truePct =
    income !== 0
      ? new Decimal(netWorthChangeExMarket).div(income).times(100).toNumber()
      : 0;
  const naivePct =
    income !== 0
      ? new Decimal(params.amountTransferredToSavings).div(income).times(100).toNumber()
      : 0;
  return {
    trueSavingsRatePct: truePct,
    naiveSavingsRatePct: naivePct,
    netWorthChangeExMarket,
    amountTransferredToSavings: params.amountTransferredToSavings,
    totalNetIncome: income,
    differencePts: naivePct - truePct,
  };
}

export interface Movement {
  date: Date;
  amount: Pence; // positive = into savings, negative = out to current
  fromAccountId: string;
  toAccountId: string;
}

export interface RoundTrip {
  inDate: Date;
  outDate: Date;
  amountIn: Pence;
  amountReturned: Pence;
  daysBetween: number;
  returnedPct: number;
}

/**
 * Detect round trips: for each transfer INTO a savings account, look for
 * transfers back OUT to a current account within `windowDays` totalling more
 * than `thresholdPct` of the amount that went in (§4.11).
 */
export function detectRoundTrips(params: {
  movementsIntoSavings: Movement[]; // amount > 0
  movementsOutOfSavings: Movement[]; // amount > 0 (magnitude leaving savings)
  windowDays?: number;
  thresholdPct?: number;
}): RoundTrip[] {
  const windowDays = params.windowDays ?? 45;
  const thresholdPct = params.thresholdPct ?? 50;
  const trips: RoundTrip[] = [];
  const outs = [...params.movementsOutOfSavings].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );
  const consumed = new Set<number>();

  for (const inMove of params.movementsIntoSavings) {
    let returned = 0;
    let lastOutDate = inMove.date;
    for (let i = 0; i < outs.length; i++) {
      if (consumed.has(i)) continue;
      const out = outs[i];
      const days = differenceInCalendarDays(out.date, inMove.date);
      if (days < 0 || days > windowDays) continue;
      if (out.fromAccountId !== inMove.toAccountId) continue;
      returned += out.amount;
      lastOutDate = out.date;
      consumed.add(i);
      if (returned >= inMove.amount) break;
    }
    const returnedPct =
      inMove.amount > 0
        ? new Decimal(returned).div(inMove.amount).times(100).toNumber()
        : 0;
    if (returnedPct > thresholdPct) {
      trips.push({
        inDate: inMove.date,
        outDate: lastOutDate,
        amountIn: inMove.amount,
        amountReturned: returned,
        daysBetween: differenceInCalendarDays(lastOutDate, inMove.date),
        returnedPct,
      });
    }
  }
  return trips;
}
