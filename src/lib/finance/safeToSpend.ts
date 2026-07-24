import { differenceInCalendarDays } from 'date-fns';
import { Decimal, type Pence } from './money';

/**
 * The credit-card float engine — "how much can I actually spend?" (§4.9).
 *
 * The current-account balance is a lie when nearly everything goes on an Amex
 * cleared in full on the 25th. This nets out committed-but-uncleared spend,
 * upcoming mandatory outgoings, and planned savings, so the number on the
 * dashboard is the truth.
 */

export interface SafeToSpendInput {
  currentAccountClearedBalance: Pence;
  creditCardStatementBalance: Pence; // clears on the due date
  creditCardSpendSinceStatement: Pence; // committed, clears next cycle
  mandatoryStillDueBeforePayday: Pence;
  plannedSavingsNotYetMade: Pence;
  emergencyBuffer?: Pence; // default £200
  today: Date;
  nextPayday: Date;
}

export interface SafeToSpendLine {
  label: string;
  amount: Pence; // negative = subtracted
}

export interface SafeToSpendResult {
  safeToSpend: Pence;
  isNegative: boolean;
  lines: SafeToSpendLine[];
  daysUntilPayday: number;
  perDayRemaining: Pence; // safeToSpend / max(daysUntilPayday, 1)
}

export const DEFAULT_EMERGENCY_BUFFER: Pence = 200_00;

export function computeSafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  const buffer = input.emergencyBuffer ?? DEFAULT_EMERGENCY_BUFFER;
  const lines: SafeToSpendLine[] = [
    { label: 'Current account cleared balance', amount: input.currentAccountClearedBalance },
    { label: 'Credit card statement (clears next)', amount: -input.creditCardStatementBalance },
    { label: 'Card spend since statement', amount: -input.creditCardSpendSinceStatement },
    { label: 'Mandatory outgoings still due before payday', amount: -input.mandatoryStillDueBeforePayday },
    { label: 'Planned savings not yet moved', amount: -input.plannedSavingsNotYetMade },
    { label: 'Emergency buffer', amount: -buffer },
  ];
  const safeToSpend = lines.reduce((a, l) => a + l.amount, 0);
  const daysUntilPayday = Math.max(
    0,
    differenceInCalendarDays(input.nextPayday, input.today),
  );
  const perDayRemaining = new Decimal(safeToSpend)
    .div(Math.max(daysUntilPayday, 1))
    .round()
    .toNumber();

  return {
    safeToSpend,
    isNegative: safeToSpend < 0,
    lines,
    daysUntilPayday,
    perDayRemaining,
  };
}
