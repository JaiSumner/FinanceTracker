import { differenceInCalendarMonths } from 'date-fns';
import { clampNonNegative, Decimal, roundPence, type Pence } from './money';

/**
 * Sinking funds (§5.4) — first-class support for irregular costs (Master's
 * fees, holidays, Christmas, car maintenance, insurance renewals). Set the
 * total needed and the date; the app returns the required monthly contribution
 * and whether you're behind.
 */

export interface SinkingFundInput {
  targetAmount: Pence;
  targetDate: Date;
  currentBalance: Pence;
  today: Date;
  /** When contributions started, to gauge whether we're on schedule. */
  startDate?: Date;
}

export interface SinkingFundResult {
  monthsRemaining: number;
  requiredMonthly: Pence;
  /** Where the balance "should" be by now if contributing evenly since start. */
  expectedBalanceNow: Pence;
  behindBy: Pence; // >0 means behind schedule
  onTrack: boolean;
  pctFunded: number;
}

export function sinkingFund(input: SinkingFundInput): SinkingFundResult {
  const monthsRemaining = Math.max(
    0,
    differenceInCalendarMonths(input.targetDate, input.today),
  );
  const outstanding = clampNonNegative(input.targetAmount - input.currentBalance);
  const requiredMonthly =
    monthsRemaining > 0
      ? roundPence(new Decimal(outstanding).div(monthsRemaining))
      : outstanding;

  // Expected progress along an even contribution line from start → target.
  let expectedBalanceNow = 0;
  if (input.startDate) {
    const totalMonths = Math.max(
      1,
      differenceInCalendarMonths(input.targetDate, input.startDate),
    );
    const elapsed = Math.min(
      totalMonths,
      Math.max(0, differenceInCalendarMonths(input.today, input.startDate)),
    );
    expectedBalanceNow = roundPence(
      new Decimal(input.targetAmount).times(elapsed).div(totalMonths),
    );
  }
  const behindBy = clampNonNegative(expectedBalanceNow - input.currentBalance);
  return {
    monthsRemaining,
    requiredMonthly,
    expectedBalanceNow,
    behindBy,
    onTrack: behindBy === 0,
    pctFunded:
      input.targetAmount > 0
        ? new Decimal(input.currentBalance).div(input.targetAmount).times(100).toNumber()
        : 0,
  };
}

/** Combined monthly commitment across all sinking funds (§5.4). */
export function totalSinkingCommitment(funds: SinkingFundResult[]): Pence {
  return funds.reduce((a, f) => a + f.requiredMonthly, 0);
}
