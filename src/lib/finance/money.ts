import Decimal from 'decimal.js';

/**
 * Money primitives.
 *
 * Every monetary value in this app is stored and passed around as an integer
 * number of **pence** (`Pence`). Pounds/decimals only ever appear at the render
 * layer. All arithmetic that can produce fractional pence (interest, tax,
 * percentages, projections) goes through `decimal.js` so we never accumulate
 * binary-float error. See §2 (decimal.js) and §9 (rounding).
 */

// Configure Decimal for financial precision. 34 significant digits is ample and
// rounds half-away-from-zero, the conventional rounding for currency.
Decimal.set({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

/** Integer pence. Nominal type to make accidental pound/pence mixing visible. */
export type Pence = number;

export const ZERO: Pence = 0;

/** Convert a pounds value (e.g. 41200 or 12.34) to integer pence. */
export function toPence(pounds: number | string): Pence {
  return new Decimal(pounds).times(100).round().toNumber();
}

/** Convert integer pence to a pounds number (may be fractional for display). */
export function toPounds(pence: Pence): number {
  return new Decimal(pence).div(100).toNumber();
}

/** Round any fractional-pence Decimal/number to the nearest whole penny. */
export function roundPence(value: Decimal.Value): Pence {
  return new Decimal(value).round().toNumber();
}

/** Sum a list of pence values exactly. */
export function sumPence(values: Pence[]): Pence {
  return values.reduce<Pence>((acc, v) => acc + v, 0);
}

/**
 * Multiply pence by a rate/factor and round to the penny.
 * e.g. applyRate(10000, 0.08) => 800 (8% of £100.00).
 */
export function applyRate(pence: Pence, rate: Decimal.Value): Pence {
  return new Decimal(pence).times(rate).round().toNumber();
}

/** Percentage of a base, in pence, rounded to the penny. pct is 0..100. */
export function pctOf(pence: Pence, pct: Decimal.Value): Pence {
  return new Decimal(pence).times(pct).div(100).round().toNumber();
}

/**
 * Allocate a total across weights so the parts sum EXACTLY to the total
 * (largest-remainder method). Prevents category totals drifting from the parent
 * total by a penny. See §9 "category totals sum exactly to the parent total".
 */
export function allocate(total: Pence, weights: number[]): Pence[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) return weights.map(() => 0);
  const exact = weights.map((w) => new Decimal(total).times(w).div(weightSum));
  const floored = exact.map((d) => d.floor().toNumber());
  let remainder = total - floored.reduce((a, b) => a + b, 0);
  // Distribute the leftover pennies to the largest fractional parts.
  const order = exact
    .map((d, i) => ({ i, frac: d.minus(d.floor()).toNumber() }))
    .sort((a, b) => b.frac - a.frac);
  const result = [...floored];
  for (let k = 0; remainder > 0 && k < order.length; k++, remainder--) {
    result[order[k].i] += 1;
  }
  return result;
}

/** Clamp pence to be at least zero. */
export function clampNonNegative(pence: Pence): Pence {
  return pence < 0 ? 0 : pence;
}

/** Re-export Decimal so engine modules share one configured instance. */
export { Decimal };
