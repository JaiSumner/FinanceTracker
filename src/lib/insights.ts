import type { PortableData } from '@/types';
import { monthTotals, sortedSnapshots, detectRoundTripsFromData } from '@/lib/derive';
import { formatMoney } from '@/lib/format';
import type { Pence } from '@/lib/finance';

/**
 * Automatically computed, plainly-worded observations (§5.10). All derived from
 * real data, never hard-coded.
 */
export interface Insight {
  id: string;
  text: string;
  tone: 'good' | 'bad' | 'warn' | 'info';
}

export interface CategoryStat {
  category: string;
  total: Pence;
  rolling3: Pence;
  momVariance: Pence;
}

export function categoryStats(data: PortableData): CategoryStat[] {
  const snaps = sortedSnapshots(data);
  const last = snaps[snaps.length - 1];
  if (!last) return [];
  const totalsFor = (offset: number) => {
    const snap = snaps[snaps.length - 1 - offset];
    const map = new Map<string, Pence>();
    if (!snap) return map;
    for (const l of [...snap.mandatoryLines, ...snap.freeLines]) {
      map.set(l.category ?? l.label, (map.get(l.category ?? l.label) ?? 0) + l.amount);
    }
    return map;
  };
  const cur = totalsFor(0);
  const prev = totalsFor(1);
  const p2 = totalsFor(2);
  return [...cur.entries()]
    .map(([category, total]) => ({
      category,
      total,
      rolling3: Math.round((total + (prev.get(category) ?? 0) + (p2.get(category) ?? 0)) / 3),
      momVariance: total - (prev.get(category) ?? 0),
    }))
    .sort((a, b) => b.total - a.total);
}

export function merchantAnalysis(data: PortableData): { bySpend: { merchant: string; total: Pence }[]; byFrequency: { merchant: string; count: number }[] } {
  const spend = new Map<string, Pence>();
  const freq = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.type !== 'Spend' || !t.merchant) continue;
    spend.set(t.merchant, (spend.get(t.merchant) ?? 0) + Math.abs(t.amount));
    freq.set(t.merchant, (freq.get(t.merchant) ?? 0) + 1);
  }
  return {
    bySpend: [...spend.entries()].map(([merchant, total]) => ({ merchant, total })).sort((a, b) => b.total - a.total).slice(0, 10),
    byFrequency: [...freq.entries()].map(([merchant, count]) => ({ merchant, count })).sort((a, b) => b.count - a.count).slice(0, 10),
  };
}

export function buildInsights(data: PortableData): Insight[] {
  const insights: Insight[] = [];
  const snaps = sortedSnapshots(data);
  const last = snaps[snaps.length - 1];
  if (!last) return insights;

  // Eating out vs groceries
  const eatingOut = last.freeLines.find((l) => (l.category ?? l.label).toLowerCase().includes('eating'))?.amount ?? 0;
  const groceries = last.mandatoryLines.find((l) => (l.category ?? l.label).toLowerCase().includes('grocer') || (l.category ?? l.label).toLowerCase().includes('food'))?.amount ?? 0;
  if (groceries > 0 && eatingOut > 0) {
    const ratio = eatingOut / groceries;
    insights.push({ id: 'eating-vs-grocery', tone: ratio > 1 ? 'warn' : 'good', text: `Eating out is ${ratio.toFixed(1)}× your grocery spend this month.` });
  }

  // Subscriptions annualised
  const subs = data.recurringTemplates.filter((r) => r.category === 'Subscriptions');
  const subMonthly = subs.reduce((a, r) => a + r.amount, 0);
  if (subMonthly > 0) {
    insights.push({ id: 'subs', tone: 'info', text: `Your subscriptions cost ${formatMoney(subMonthly)}/month — ${formatMoney(subMonthly * 12)}/year.` });
  }

  // Leftover consumed streak
  let streak = 0;
  for (let i = snaps.length - 1; i >= 0; i--) {
    if (monthTotals(snaps[i]).leftover <= 0) streak++;
    else break;
  }
  if (streak >= 2) {
    insights.push({ id: 'leftover', tone: 'bad', text: `Your leftover has been fully consumed for ${streak} consecutive months.` });
  }

  // Round trips (§4.11)
  const trips = detectRoundTripsFromData(data);
  for (const t of trips.slice(0, 2)) {
    insights.push({ id: `roundtrip-${t.inDate.getTime()}`, tone: 'warn', text: `${formatMoney(t.amountReturned)} moved out of savings ${t.daysBetween} days after ${formatMoney(t.amountIn)} moved in — that's not really saving.` });
  }

  // Biggest category mover
  const stats = categoryStats(data);
  const mover = [...stats].sort((a, b) => Math.abs(b.momVariance) - Math.abs(a.momVariance))[0];
  if (mover && Math.abs(mover.momVariance) > 5000) {
    insights.push({ id: 'mover', tone: mover.momVariance > 0 ? 'warn' : 'good', text: `${mover.category} ${mover.momVariance > 0 ? 'rose' : 'fell'} ${formatMoney(Math.abs(mover.momVariance))} vs last month.` });
  }

  return insights;
}
