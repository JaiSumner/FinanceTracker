import {
  addMonths,
  differenceInCalendarMonths,
  format,
  isWeekend,
  setDate,
  subDays,
} from 'date-fns';

/**
 * Date helpers — everything is treated as Europe/London (§9). We keep dates as
 * local Date objects and never rely on UTC offsets for day arithmetic.
 */

/** ISO yyyy-MM for a month key. */
export function monthKey(date: Date): string {
  return format(date, 'yyyy-MM');
}

function isHoliday(date: Date, holidays: string[]): boolean {
  return holidays.includes(format(date, 'yyyy-MM-dd'));
}

/**
 * Resolve the actual payday for a given year/month. If the nominal day lands on
 * a weekend or bank holiday, pay lands on the PRECEDING working day (§Settings).
 */
export function resolvePayday(
  year: number,
  monthIndex0: number,
  payDayOfMonth: number,
  holidays: string[] = [],
): Date {
  let candidate = setDate(new Date(year, monthIndex0, 1), payDayOfMonth);
  while (isWeekend(candidate) || isHoliday(candidate, holidays)) {
    candidate = subDays(candidate, 1);
  }
  return candidate;
}

/** The next payday on or after `from`. */
export function nextPayday(
  from: Date,
  payDayOfMonth: number,
  holidays: string[] = [],
): Date {
  const thisMonth = resolvePayday(from.getFullYear(), from.getMonth(), payDayOfMonth, holidays);
  if (thisMonth >= startOfDay(from)) return thisMonth;
  const next = addMonths(from, 1);
  return resolvePayday(next.getFullYear(), next.getMonth(), payDayOfMonth, holidays);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * The month whose data I fill in ON payday — the "month-behind" rule (§5.2).
 * Paid on the 24th of July → I enter June's completed data.
 */
export function monthBehindKey(payday: Date): string {
  return monthKey(addMonths(payday, -1));
}

/** Months between two yyyy-MM keys (can be negative). */
export function monthsBetweenKeys(a: string, b: string): number {
  return differenceInCalendarMonths(parseMonthKey(b), parseMonthKey(a));
}

export function parseMonthKey(key: string): Date {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
