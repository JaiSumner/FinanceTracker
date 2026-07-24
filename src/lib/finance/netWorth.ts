import { Decimal, type Pence } from './money';

/**
 * Net worth and its change attribution (§4.10).
 * netWorth = Σ(assets) − Σ(liabilities), with combinable toggle filters.
 */

export interface NetWorthAccount {
  id: string;
  balance: Pence; // signed: liabilities are negative
  isAsset: boolean;
  isPension: boolean;
  isProperty: boolean; // property equity contribution
  isMortgage: boolean;
  isCrypto: boolean;
  isLiquid: boolean; // cash & easily-sellable investments
  includeInNetWorth: boolean;
}

export interface NetWorthFilters {
  includePension: boolean;
  includeProperty: boolean;
  includeMortgage: boolean;
  liquidOnly: boolean;
  includeCrypto: boolean;
}

export const DEFAULT_NET_WORTH_FILTERS: NetWorthFilters = {
  includePension: true,
  includeProperty: true,
  includeMortgage: true,
  liquidOnly: false,
  includeCrypto: true,
};

export function accountCountsToNetWorth(
  a: NetWorthAccount,
  f: NetWorthFilters,
): boolean {
  if (!a.includeInNetWorth) return false;
  if (a.isPension && !f.includePension) return false;
  if (a.isProperty && !f.includeProperty) return false;
  if (a.isMortgage && !f.includeMortgage) return false;
  if (a.isCrypto && !f.includeCrypto) return false;
  if (f.liquidOnly && !a.isLiquid) return false;
  return true;
}

export interface NetWorthResult {
  total: Pence;
  assets: Pence;
  liabilities: Pence;
  included: string[]; // account ids counted
}

export function computeNetWorth(
  accounts: NetWorthAccount[],
  filters: NetWorthFilters = DEFAULT_NET_WORTH_FILTERS,
): NetWorthResult {
  let assets = 0;
  let liabilities = 0;
  const included: string[] = [];
  for (const a of accounts) {
    if (!accountCountsToNetWorth(a, filters)) continue;
    included.push(a.id);
    if (a.balance >= 0) assets += a.balance;
    else liabilities += -a.balance;
  }
  return { total: assets - liabilities, assets, liabilities, included };
}

export interface NetWorthDelta {
  absolute: Pence;
  pct: number;
}

export function netWorthDelta(current: Pence, previous: Pence): NetWorthDelta {
  const absolute = current - previous;
  const pct =
    previous !== 0 ? new Decimal(absolute).div(Math.abs(previous)).times(100).toNumber() : 0;
  return { absolute, pct };
}

export interface ChangeAttribution {
  moneySaved: Pence; // net new contributions to savings/investments
  investmentGrowth: Pence; // market movement
  propertyAppreciation: Pence;
  debtRepaid: Pence;
  total: Pence;
  /** True if the balance rose but savings were ≤ 0 — the market did the work. */
  marketDidTheWork: boolean;
}

/**
 * Attribute a net-worth change to its causes (§4.10). If the balance went up
 * £400 but £520 was market movement, you actually saved nothing — make it visible.
 */
export function attributeNetWorthChange(params: {
  moneySaved: Pence;
  investmentGrowth: Pence;
  propertyAppreciation: Pence;
  debtRepaid: Pence;
}): ChangeAttribution {
  const total =
    params.moneySaved +
    params.investmentGrowth +
    params.propertyAppreciation +
    params.debtRepaid;
  return {
    ...params,
    total,
    marketDidTheWork: total > 0 && params.moneySaved <= 0,
  };
}

export interface Milestone {
  value: Pence;
  label: string;
}

export const NET_WORTH_MILESTONES: Milestone[] = [
  { value: 10_000_00, label: 'First £10k' },
  { value: 25_000_00, label: '£25k' },
  { value: 50_000_00, label: '£50k' },
  { value: 100_000_00, label: '£100k' },
];

/** Milestones crossed between two net-worth values (for chart annotations). */
export function milestonesCrossed(previous: Pence, current: Pence): Milestone[] {
  return NET_WORTH_MILESTONES.filter((m) => previous < m.value && current >= m.value);
}
