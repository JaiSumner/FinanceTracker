import { describe, expect, it } from 'vitest';
import { toPence } from './money';
import {
  attributeNetWorthChange,
  computeNetWorth,
  DEFAULT_NET_WORTH_FILTERS,
  milestonesCrossed,
  netWorthDelta,
  type NetWorthAccount,
} from './netWorth';

const acc = (over: Partial<NetWorthAccount>): NetWorthAccount => ({
  id: over.id ?? 'x',
  balance: 0,
  isAsset: true,
  isPension: false,
  isProperty: false,
  isMortgage: false,
  isCrypto: false,
  isLiquid: true,
  includeInNetWorth: true,
  ...over,
});

describe('net worth with filters (§4.10)', () => {
  const accounts: NetWorthAccount[] = [
    acc({ id: 'cash', balance: toPence(10000), isLiquid: true }),
    acc({ id: 'pension', balance: toPence(6000), isPension: true, isLiquid: false }),
    acc({ id: 'property', balance: toPence(20000), isProperty: true, isLiquid: false }),
    acc({ id: 'mortgage', balance: toPence(-80000), isAsset: false, isMortgage: true, isLiquid: false }),
    acc({ id: 'crypto', balance: toPence(1000), isCrypto: true, isLiquid: false }),
  ];

  it('sums assets minus liabilities with all included', () => {
    const r = computeNetWorth(accounts, DEFAULT_NET_WORTH_FILTERS);
    expect(r.total).toBe(toPence(10000 + 6000 + 20000 - 80000 + 1000));
    expect(r.liabilities).toBe(toPence(80000));
  });

  it('excludes pension when toggled off', () => {
    const r = computeNetWorth(accounts, { ...DEFAULT_NET_WORTH_FILTERS, includePension: false });
    expect(r.included).not.toContain('pension');
  });

  it('liquid-only keeps just cash', () => {
    const r = computeNetWorth(accounts, { ...DEFAULT_NET_WORTH_FILTERS, liquidOnly: true });
    expect(r.included).toEqual(['cash']);
    expect(r.total).toBe(toPence(10000));
  });

  it('excludes crypto when toggled off', () => {
    const r = computeNetWorth(accounts, { ...DEFAULT_NET_WORTH_FILTERS, includeCrypto: false });
    expect(r.included).not.toContain('crypto');
  });
});

describe('deltas and attribution (§4.10)', () => {
  it('computes month-over-month delta in £ and %', () => {
    const d = netWorthDelta(toPence(11000), toPence(10000));
    expect(d.absolute).toBe(toPence(1000));
    expect(d.pct).toBeCloseTo(10, 5);
  });

  it('flags when the market did the work, not saving', () => {
    // Balance up £400 but £520 was market movement → saved nothing.
    const a = attributeNetWorthChange({
      moneySaved: toPence(-120),
      investmentGrowth: toPence(520),
      propertyAppreciation: 0,
      debtRepaid: 0,
    });
    expect(a.total).toBe(toPence(400));
    expect(a.marketDidTheWork).toBe(true);
  });

  it('detects crossed milestones', () => {
    const crossed = milestonesCrossed(toPence(9000), toPence(26000));
    expect(crossed.map((m) => m.label)).toEqual(['First £10k', '£25k']);
  });
});
