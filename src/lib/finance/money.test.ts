import { describe, expect, it } from 'vitest';
import {
  allocate,
  applyRate,
  clampNonNegative,
  pctOf,
  roundPence,
  sumPence,
  toPence,
  toPounds,
} from './money';

describe('money primitives (§2, §9 rounding)', () => {
  it('converts pounds to integer pence without float error', () => {
    expect(toPence(12.34)).toBe(1234);
    expect(toPence(0.1 + 0.2)).toBe(30); // 0.30000000000000004 → 30
    expect(toPence('41200')).toBe(4120000);
  });
  it('converts pence back to pounds', () => {
    expect(toPounds(254557)).toBe(2545.57);
  });
  it('applies a rate and rounds to the penny', () => {
    expect(applyRate(10000, 0.08)).toBe(800);
    expect(applyRate(333, 0.5)).toBe(167); // 166.5 rounds half-up
  });
  it('computes a percentage of a base', () => {
    expect(pctOf(20000, 8)).toBe(1600);
  });
  it('sums exactly', () => {
    expect(sumPence([100, 200, 333])).toBe(633);
  });
  it('clamps negatives to zero', () => {
    expect(clampNonNegative(-50)).toBe(0);
    expect(clampNonNegative(50)).toBe(50);
  });
  it('rounds arbitrary decimals to a penny', () => {
    expect(roundPence(166.5)).toBe(167);
    expect(roundPence(166.4)).toBe(166);
  });
});

describe('allocate — parts sum exactly to the parent total (§9)', () => {
  it('distributes leftover pennies by largest remainder', () => {
    const parts = allocate(100, [1, 1, 1]); // 100 / 3
    expect(sumPence(parts)).toBe(100);
    expect(parts.sort((a, b) => a - b)).toEqual([33, 33, 34]);
  });
  it('handles zero weights', () => {
    expect(allocate(500, [0, 0])).toEqual([0, 0]);
  });
  it('always sums to the total for arbitrary weights', () => {
    const total = 999983;
    const parts = allocate(total, [3, 7, 11, 2, 5]);
    expect(sumPence(parts)).toBe(total);
  });
});
