import { toPounds } from './money';
import type { Pence } from '@/types';

/**
 * Render-layer formatting. Negatives use a real minus sign, not parentheses.
 * Positive changes are prefixed with '+'.
 */
const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gbp0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

export function fmt(pence: Pence, opts: { sign?: boolean; whole?: boolean } = {}): string {
  const pounds = toPounds(pence);
  const f = opts.whole ? gbp0 : gbp;
  const abs = f.format(Math.abs(pounds));
  if (pounds < 0) return `−${abs}`;
  if (opts.sign && pounds > 0) return `+${abs}`;
  return abs;
}

export function fmtPct(pct: number, sign = false): string {
  const s = sign && pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${s}${Math.abs(pct).toFixed(1)}%`;
}

export function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}
