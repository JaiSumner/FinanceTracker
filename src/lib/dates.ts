import { addMonths, format, isWeekend, setDate, subDays } from 'date-fns';

/** Date helpers. Everything is treated as local (Europe/London) time. */

export function monthKey(date: Date): string {
  return format(date, 'yyyy-MM');
}

export function parseMonthKey(key: string): Date {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

export function formatMonth(key: string): string {
  return format(parseMonthKey(key), 'MMMM yyyy');
}

export function formatMonthShort(key: string): string {
  return format(parseMonthKey(key), "MMM ''yy");
}

/** The month you fill in on payday — last completed month (the month-behind rule). */
export function defaultEntryMonth(today: Date): string {
  return monthKey(addMonths(today, -1));
}

/** A window of the most recent `count` months, oldest first, ending this month. */
export function recentMonths(today: Date, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(monthKey(addMonths(today, -i)));
  return out;
}

/** Payday resolved to the preceding working day if it lands on a weekend. */
export function resolvePayday(year: number, monthIndex: number, payday: number): Date {
  let d = setDate(new Date(year, monthIndex, 1), payday);
  while (isWeekend(d)) d = subDays(d, 1);
  return d;
}

export { addMonths };
