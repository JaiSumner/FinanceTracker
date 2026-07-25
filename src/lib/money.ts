import Decimal from 'decimal.js';
import type { Pence } from '@/types';

/**
 * Money is always integer pence. Anything that can produce fractional pence
 * (tax, interest, projections) goes through decimal.js so float error never
 * accumulates. Pounds appear only at the render layer.
 */
Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export function toPence(pounds: number | string): Pence {
  return new Decimal(pounds).times(100).round().toNumber();
}

export function toPounds(pence: Pence): number {
  return new Decimal(pence).div(100).toNumber();
}

export function roundPence(value: Decimal.Value): Pence {
  return new Decimal(value).round().toNumber();
}

export function sumPence(values: Pence[]): Pence {
  return values.reduce<Pence>((a, v) => a + v, 0);
}

export function applyRate(pence: Pence, rate: Decimal.Value): Pence {
  return new Decimal(pence).times(rate).round().toNumber();
}

export function clampNonNegative(pence: Pence): Pence {
  return pence < 0 ? 0 : pence;
}

export { Decimal };
