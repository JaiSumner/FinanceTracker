import type { Account, MonthEntry, PortableData, Pence } from '@/types';
import { computeNetWorth, rollingAverage, variance, type NetWorthFilters, type Variance } from './calc';
import { sumPence } from './money';

/** Small derivations shared by the screens. */

export function sortedMonths(data: PortableData): MonthEntry[] {
  return [...data.months].sort((a, b) => a.month.localeCompare(b.month));
}
export function latestMonth(data: PortableData): MonthEntry | null {
  const s = sortedMonths(data);
  return s[s.length - 1] ?? null;
}

export function accountsById(data: PortableData): Map<string, Account> {
  return new Map(data.accounts.map((a) => [a.id, a]));
}

/** Total income for a month, optionally dropping PIP (the "what if" toggle). */
export function incomeTotal(m: MonthEntry, includePip: boolean): Pence {
  return m.income.filter((l) => includePip || !/pip/i.test(l.label)).reduce((a, l) => a + l.amount, 0);
}

export interface MonthActuals {
  income: Pence;
  essentials: Pence;
  savings: Pence;
  masters: Pence;
  fun: Pence;
  leftover: Pence; // income − essentials − masters
  unaccounted: Pence; // leftover − savings − fun
}

export function monthActuals(m: MonthEntry, includePip = true): MonthActuals {
  const income = incomeTotal(m, includePip);
  const essentials = sumPence(m.essentials.map((l) => l.amount));
  const savings = sumPence(m.savings.map((l) => l.amount));
  const masters = m.mastersFund;
  const fun = m.funMoneyTotal;
  const leftover = income - essentials - masters;
  return { income, essentials, savings, masters, fun, leftover, unaccounted: leftover - savings - fun };
}

/** Net worth from a set of balances, applying the filters. */
export function netWorthFromBalances(data: PortableData, balances: Map<string, Pence>, filters: NetWorthFilters): Pence {
  const list = data.accounts.map((a) => ({
    balance: balances.get(a.id) ?? a.balance,
    includeInNetWorth: a.includeInNetWorth,
    isPension: a.isPension,
    isProperty: a.isProperty,
    isLiquid: a.isLiquid,
    archived: a.archived,
  }));
  return computeNetWorth(list, filters);
}

export function balancesForMonth(m: MonthEntry): Map<string, Pence> {
  return new Map(m.accountBalances.map((b) => [b.accountId, b.balance]));
}

export interface NetWorthPoint {
  month: string;
  value: Pence;
}
export function netWorthSeries(data: PortableData, filters: NetWorthFilters): NetWorthPoint[] {
  return sortedMonths(data).map((m) => ({ month: m.month, value: netWorthFromBalances(data, balancesForMonth(m), filters) }));
}

export const DEFAULT_FILTERS: NetWorthFilters = { includePension: true, includeProperty: true, liquidOnly: false };

/** Current net worth: from the latest month's balances, else account.balance. */
export function currentNetWorth(data: PortableData, filters: NetWorthFilters): Pence {
  const latest = latestMonth(data);
  const balances = latest ? balancesForMonth(latest) : new Map(data.accounts.map((a) => [a.id, a.balance]));
  return netWorthFromBalances(data, balances, filters);
}

export interface PlanActual {
  essentials: Variance;
  savings: Variance;
  fun: Variance;
  /** Rolling 3-month actuals for the pattern, not one bad month. */
  rolling: { essentials: Pence; savings: Pence; fun: Pence };
}

export function planVsActual(data: PortableData, includePip = true): PlanActual | null {
  const months = sortedMonths(data);
  const latest = months[months.length - 1];
  if (!latest) return null;
  const s = data.settings;
  const plannedEss = sumPence(s.plannedEssentials.map((l) => l.amount));
  const plannedSav = sumPence(s.plannedSavings.map((l) => l.amount));
  const a = monthActuals(latest, includePip);
  const last3 = months.slice(-3).map((m) => monthActuals(m, includePip));
  return {
    essentials: variance(plannedEss, a.essentials),
    savings: variance(plannedSav, a.savings),
    fun: variance(s.plannedFunMoney, a.fun),
    rolling: {
      essentials: rollingAverage(last3.map((x) => x.essentials)),
      savings: rollingAverage(last3.map((x) => x.savings)),
      fun: rollingAverage(last3.map((x) => x.fun)),
    },
  };
}
