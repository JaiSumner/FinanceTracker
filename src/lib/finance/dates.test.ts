import { describe, expect, it } from 'vitest';
import {
  isLeapYear,
  monthBehindKey,
  monthKey,
  nextPayday,
  resolvePayday,
} from './dates';

describe('payday resolution (§9)', () => {
  it('pays on the 24th when it is a weekday', () => {
    // 24 July 2026 is a Friday.
    const d = resolvePayday(2026, 6, 24);
    expect(monthKey(d)).toBe('2026-07');
    expect(d.getDate()).toBe(24);
  });

  it('rolls back to the preceding working day on a weekend', () => {
    // 24 October 2026 is a Saturday → pay lands Friday the 23rd.
    const d = resolvePayday(2026, 9, 24);
    expect(d.getDate()).toBe(23);
  });

  it('rolls back past a bank holiday', () => {
    // If the 24th were a holiday and 23rd a weekend, keep stepping back.
    const d = resolvePayday(2026, 9, 24, ['2026-10-23']);
    expect(d.getDate()).toBe(22);
  });

  it('finds the next payday on or after a date', () => {
    const d = nextPayday(new Date('2026-07-25'), 24);
    expect(monthKey(d)).toBe('2026-08');
  });
});

describe('month-behind rule (§5.2)', () => {
  it('paid on 24 July → enter Junes data', () => {
    expect(monthBehindKey(new Date('2026-07-24'))).toBe('2026-06');
  });
});

describe('leap years (§9)', () => {
  it('identifies leap years correctly', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
  });
});
