import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { toPounds, type Pence } from '@/lib/finance/money';

/**
 * Render-layer formatting (§8). Negative numbers use a real minus sign (not
 * parentheses); positive changes are prefixed with '+'. Numbers are meant to be
 * shown in a tabular-numeral monospace face.
 */

const gbp = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const gbp0 = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export interface MoneyFormatOptions {
  showSign?: boolean; // prefix '+' for positive
  noDecimals?: boolean;
}

export function formatMoney(pence: Pence, opts: MoneyFormatOptions = {}): string {
  const pounds = toPounds(pence);
  const fmt = opts.noDecimals ? gbp0 : gbp;
  // Intl renders negatives with a Unicode minus already; force it consistently.
  const abs = fmt.format(Math.abs(pounds));
  if (pounds < 0) return `−${abs}`;
  if (opts.showSign && pounds > 0) return `+${abs}`;
  return abs;
}

export function formatPct(pct: number, opts: { showSign?: boolean; decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 1;
  const sign = opts.showSign && pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${sign}${Math.abs(pct).toFixed(decimals)}%`;
}

export function signClass(value: number): string {
  if (value > 0) return 'text-income';
  if (value < 0) return 'text-essential';
  return 'text-current';
}

export function formatMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return format(new Date(y, m - 1, 1), 'MMMM yyyy');
}

export function formatMonthKeyShort(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return format(new Date(y, m - 1, 1), "MMM ''yy");
}

export function formatDate(iso: string): string {
  return format(parseISO(iso), 'd MMM yyyy');
}

export function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

export function relativeTime(iso: string | null): string {
  if (!iso) return 'never';
  return formatDistanceToNowStrict(parseISO(iso), { addSuffix: true });
}
