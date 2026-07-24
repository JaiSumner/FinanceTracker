import { differenceInCalendarDays, parseISO } from 'date-fns';
import type {
  Account,
  MonthlySnapshot,
  PortableData,
  Transaction,
} from '@/types';
import {
  attributeGrowth,
  computeNetWorth,
  computeSafeToSpend,
  cumulativeAttribution,
  DATED_CHANGES,
  detectRoundTrips,
  isaAllowanceStatus,
  monthBehindKey,
  monthKey,
  nextPayday,
  sinkingFund,
  type NetWorthAccount,
  type NetWorthFilters,
  type Pence,
} from '@/lib/finance';

/**
 * Derivations that wire the pure engine to stored data. Pure functions; screens
 * call them inside useMemo. Every figure here is auditable back to §4.
 */

export function accountsById(data: PortableData): Map<string, Account> {
  return new Map(data.accounts.map((a) => [a.id, a]));
}

export function latestSnapshot(data: PortableData): MonthlySnapshot | null {
  const sorted = [...data.monthlySnapshots].sort((a, b) => a.month.localeCompare(b.month));
  return sorted[sorted.length - 1] ?? null;
}

export function sortedSnapshots(data: PortableData): MonthlySnapshot[] {
  return [...data.monthlySnapshots].sort((a, b) => a.month.localeCompare(b.month));
}

/** Latest known balance per account: from the most recent snapshot, else opening. */
export function currentBalances(data: PortableData): Map<string, Pence> {
  const map = new Map<string, Pence>();
  for (const a of data.accounts) map.set(a.id, a.openingBalance);
  for (const snap of sortedSnapshots(data)) {
    for (const b of snap.accountBalances) map.set(b.accountId, b.balance);
  }
  return map;
}

function toNetWorthAccount(acc: Account, balance: Pence): NetWorthAccount {
  return {
    id: acc.id,
    balance,
    isAsset: acc.isAsset,
    isPension: acc.type === 'Pension',
    isProperty: acc.type === 'Property',
    isMortgage: acc.type === 'Mortgage',
    isCrypto: acc.type === 'Crypto',
    isLiquid: acc.includeInLiquidNetWorth,
    includeInNetWorth: acc.includeInNetWorth && !acc.archived,
  };
}

export function netWorthAccounts(data: PortableData, balances = currentBalances(data)): NetWorthAccount[] {
  return data.accounts.map((a) => toNetWorthAccount(a, balances.get(a.id) ?? a.openingBalance));
}

export function currentNetWorth(data: PortableData, filters: NetWorthFilters) {
  return computeNetWorth(netWorthAccounts(data), filters);
}

export interface NetWorthPoint {
  month: string;
  value: Pence;
  estimated: boolean;
}

/** Month-by-month net worth series from snapshots, applying the filters. */
export function netWorthSeries(data: PortableData, filters: NetWorthFilters): NetWorthPoint[] {
  const snaps = sortedSnapshots(data);
  return snaps.map((snap) => {
    const balances = new Map<string, Pence>();
    for (const a of data.accounts) balances.set(a.id, a.openingBalance);
    for (const b of snap.accountBalances) balances.set(b.accountId, b.balance);
    const nw = computeNetWorth(netWorthAccounts(data, balances), filters);
    return { month: snap.month, value: nw.total, estimated: !snap.isComplete };
  });
}

export interface MonthTotals {
  income: Pence;
  mandatory: Pence;
  savings: Pence;
  free: Pence;
  leftover: Pence;
}

export function monthTotals(snap: MonthlySnapshot): MonthTotals {
  const sum = (xs: { amount: Pence }[]) => xs.reduce((a, x) => a + x.amount, 0);
  const income = sum(snap.incomeLines);
  const mandatory = sum(snap.mandatoryLines);
  const savings = sum(snap.savingsLines);
  const free = snap.freeLines.length ? sum(snap.freeLines) : snap.freeSpendTotal;
  return { income, mandatory, savings, free, leftover: income - mandatory - savings - free };
}

/** Transactions within a given YYYY-MM. */
export function transactionsInMonth(data: PortableData, month: string): Transaction[] {
  return data.transactions.filter((t) => t.date.startsWith(month));
}

/** The month the user should be entering on payday — the month-behind rule. */
export function currentEntryMonth(data: PortableData, today: Date): string {
  const pd = nextPayday(today, data.settings.payday);
  return monthBehindKey(pd);
}

/** Outstanding owed-to-me across reimbursable transactions (§5.3). */
export function outstandingReimbursements(data: PortableData): Pence {
  return data.transactions
    .filter((t) => t.isReimbursable && !t.reimbursedDate)
    .reduce((a, t) => a + Math.max(0, t.reimbursedAmount), 0);
}

// ---- Safe to spend (§4.9) ----
export function safeToSpendModel(data: PortableData, today: Date) {
  const balances = currentBalances(data);
  const currentAccounts = data.accounts.filter(
    (a) => a.type === 'Current' && !a.archived,
  );
  const currentBalanceTotal = currentAccounts.reduce(
    (a, acc) => a + (balances.get(acc.id) ?? acc.openingBalance),
    0,
  );

  const cards = data.accounts.filter((a) => a.type === 'CreditCard' && !a.archived);
  const statementBalance = cards.reduce((a, c) => a + (c.currentStatementBalance ?? 0), 0);
  const pendingSpend = cards.reduce((a, c) => a + (c.pendingSpendSinceStatement ?? 0), 0);

  const pd = nextPayday(today, data.settings.payday);
  const thisMonth = monthKey(today);

  // Mandatory still due before payday: recurring monthly bills not yet paid this
  // month (rough proxy — any monthly mandatory template with no matching txn).
  const paidThisMonth = new Set(
    transactionsInMonth(data, thisMonth)
      .filter((t) => t.bucket === 'Mandatory')
      .map((t) => t.category + '|' + Math.abs(t.amount)),
  );
  const mandatoryDue = data.recurringTemplates
    .filter((r) => r.bucket === 'Mandatory' && r.frequency === 'Monthly' && r.autoCreate)
    .filter((r) => !paidThisMonth.has(r.category + '|' + r.amount))
    .reduce((a, r) => a + r.amount, 0);

  // Planned savings not yet moved: pots' monthly contribution minus what has been
  // transferred into them this month.
  const plannedSavings = data.pots.reduce((a, pot) => a + pot.monthlyContribution, 0);

  return computeSafeToSpend({
    currentAccountClearedBalance: currentBalanceTotal,
    creditCardStatementBalance: statementBalance,
    creditCardSpendSinceStatement: pendingSpend,
    mandatoryStillDueBeforePayday: mandatoryDue,
    plannedSavingsNotYetMade: plannedSavings,
    emergencyBuffer: data.settings.emergencyBuffer,
    today,
    nextPayday: pd,
  });
}

// ---- Investment growth attribution for an account across snapshots (§4.3) ----
export function accountGrowthHistory(data: PortableData, accountId: string) {
  const snaps = sortedSnapshots(data);
  const acc = data.accounts.find((a) => a.id === accountId);
  const isPension = acc?.type === 'Pension';
  const periods = [] as ReturnType<typeof attributeGrowth>[];
  let prev: Pence | null = null;
  for (const snap of snaps) {
    const bal = snap.accountBalances.find((b) => b.accountId === accountId)?.balance;
    if (bal === undefined) continue;
    if (prev === null) {
      prev = bal;
      continue;
    }
    // Contributions: from savings lines targeting this account, plus pension.
    let contribution = snap.savingsLines
      .filter((l) => l.accountId === accountId)
      .reduce((a, l) => a + l.amount, 0);
    if (isPension) {
      contribution += snap.pensionContributionEmployee + snap.pensionContributionEmployer;
    }
    periods.push(attributeGrowth(prev, bal, [{ amount: contribution, weight: 0.5 }]));
    prev = bal;
  }
  return { periods, cumulative: cumulativeAttribution(periods) };
}

// ---- Round trips from transfer transactions (§4.11) ----
export function detectRoundTripsFromData(data: PortableData) {
  const savingsTypes = new Set(['Savings', 'CashISA', 'StocksISA', 'LISA', 'GIA', 'Crypto', 'Pot']);
  const currentTypes = new Set(['Current', 'Cash']);
  const byId = accountsById(data);
  const into: import('@/lib/finance').Movement[] = [];
  const outOf: import('@/lib/finance').Movement[] = [];
  for (const t of data.transactions) {
    if (t.type !== 'Transfer' || !t.fromAccountId || !t.toAccountId) continue;
    const from = byId.get(t.fromAccountId);
    const to = byId.get(t.toAccountId);
    if (!from || !to) continue;
    const amt = Math.abs(t.amount);
    if (currentTypes.has(from.type) && savingsTypes.has(to.type)) {
      into.push({ date: parseISO(t.date), amount: amt, fromAccountId: t.fromAccountId, toAccountId: t.toAccountId });
    }
    if (savingsTypes.has(from.type) && currentTypes.has(to.type)) {
      outOf.push({ date: parseISO(t.date), amount: amt, fromAccountId: t.fromAccountId, toAccountId: t.toAccountId });
    }
  }
  return detectRoundTrips({ movementsIntoSavings: into, movementsOutOfSavings: outOf });
}

// ---- Alerts (§5.9) ----
export type AlertSeverity = 'info' | 'warning' | 'opportunity' | 'critical';
export interface Alert {
  id: string;
  title: string;
  detail: string;
  date: string | null;
  severity: AlertSeverity;
  daysUntil: number | null;
}

export function buildAlerts(data: PortableData, today: Date): Alert[] {
  const alerts: Alert[] = [];
  const daysTo = (iso: string) => differenceInCalendarDays(parseISO(iso), today);

  // Interest rate expiry
  for (const a of data.accounts) {
    if (a.rateExpiryDate && !a.archived) {
      const d = daysTo(a.rateExpiryDate);
      if (d >= 0 && d <= data.settings.rateAlertLeadDays) {
        alerts.push({
          id: `rate-${a.id}`,
          title: `${a.name} rate expires`,
          detail: `${a.interestRatePct}% ends — reverts to ${a.rateAfterExpiryPct ?? '?'}%. Consider moving the money.`,
          date: a.rateExpiryDate,
          severity: 'warning',
          daysUntil: d,
        });
      }
    }
  }
  // Mortgage fixed-rate ending (§4.8)
  for (const m of data.mortgages) {
    if (m.fixedRateEndDate) {
      const d = daysTo(m.fixedRateEndDate);
      if (d >= 0 && d <= data.settings.mortgageAlertLeadDays) {
        alerts.push({
          id: `mortgage-${m.id}`,
          title: 'Mortgage fixed rate ending',
          detail: `${m.lender} fix ends — reverts to ${m.revertRatePct}% SVR. Start looking for a remortgage.`,
          date: m.fixedRateEndDate,
          severity: 'warning',
          daysUntil: d,
        });
      }
    }
  }
  // ISA allowance closing
  const isaSubscribed = data.monthlySnapshots
    .flatMap((s) => s.savingsLines)
    .filter((l) => {
      const acc = data.accounts.find((a) => a.id === l.accountId);
      return acc && acc.isTaxWrapped && (acc.type === 'CashISA' || acc.type === 'StocksISA' || acc.type === 'LISA');
    })
    .reduce((a, l) => a + l.amount, 0);
  const isa = isaAllowanceStatus({ subscribedThisYear: isaSubscribed, today });
  if (isa.daysRemaining <= 120 && isa.remaining > 0) {
    alerts.push({
      id: 'isa-allowance',
      title: 'ISA allowance closing',
      detail: `£${(isa.remaining / 100).toLocaleString('en-GB')} of ISA allowance unused — lost permanently on 5 April.`,
      date: null,
      severity: 'opportunity',
      daysUntil: isa.daysRemaining,
    });
  }
  // Sinking fund behind schedule
  for (const pot of data.pots) {
    if (pot.purpose === 'SinkingFund' && pot.targetAmount && pot.targetDate) {
      const sf = sinkingFund({
        targetAmount: pot.targetAmount,
        targetDate: parseISO(pot.targetDate),
        currentBalance: pot.currentBalance,
        today,
        startDate: parseISO(pot.createdAt),
      });
      if (!sf.onTrack && sf.behindBy > 0) {
        alerts.push({
          id: `sinking-${pot.id}`,
          title: `${pot.name} behind schedule`,
          detail: `£${(sf.behindBy / 100).toFixed(0)} behind — needs £${(sf.requiredMonthly / 100).toFixed(0)}/month to catch up.`,
          date: pot.targetDate,
          severity: 'warning',
          daysUntil: sf.monthsRemaining * 30,
        });
      }
    }
  }
  // Credit card payment due
  for (const c of data.accounts) {
    if (c.type === 'CreditCard' && c.paymentDueDate && (c.currentStatementBalance ?? 0) > 0) {
      const due = nextDayOfMonth(today, c.paymentDueDate);
      const d = differenceInCalendarDays(due, today);
      if (d <= 7) {
        alerts.push({
          id: `cc-${c.id}`,
          title: `${c.name} payment due`,
          detail: `£${((c.currentStatementBalance ?? 0) / 100).toFixed(2)} due on the ${c.paymentDueDate}${ordinal(c.paymentDueDate)}.`,
          date: due.toISOString(),
          severity: d <= 2 ? 'critical' : 'info',
          daysUntil: d,
        });
      }
    }
  }
  // Dated legislative changes (§4.6)
  for (const ch of DATED_CHANGES) {
    const d = daysTo(ch.effectiveFrom);
    if (d >= 0 && d <= 400) {
      alerts.push({
        id: `dated-${ch.effectiveFrom}-${ch.title}`,
        title: ch.title,
        detail: ch.detail,
        date: ch.effectiveFrom,
        severity: ch.severity,
        daysUntil: d,
      });
    }
  }
  // Custom reminders
  for (const r of data.reminders) {
    const d = daysTo(r.date);
    if (d >= 0 && d <= 60) {
      alerts.push({ id: `rem-${r.id}`, title: r.title, detail: r.detail, date: r.date, severity: 'info', daysUntil: d });
    }
  }

  return alerts.sort((a, b) => (a.daysUntil ?? 9999) - (b.daysUntil ?? 9999));
}

// ---- Net-worth change attribution between the last two snapshots (§4.10) ----
export interface ChangeAttributionResult {
  moneySaved: Pence;
  investmentGrowth: Pence;
  propertyAppreciation: Pence;
  debtRepaid: Pence;
  total: Pence;
  marketDidTheWork: boolean;
}

export function changeAttribution(data: PortableData): ChangeAttributionResult | null {
  const snaps = sortedSnapshots(data);
  if (snaps.length < 2) return null;
  const prev = snaps[snaps.length - 2];
  const cur = snaps[snaps.length - 1];
  const byId = accountsById(data);

  let investmentGrowth = 0;
  let moneySaved = 0;
  let propertyAppreciation = 0;
  let debtRepaid = 0;

  for (const acc of data.accounts) {
    const open = prev.accountBalances.find((b) => b.accountId === acc.id)?.balance;
    const close = cur.accountBalances.find((b) => b.accountId === acc.id)?.balance;
    if (open === undefined || close === undefined) continue;

    if (acc.type === 'Pension') {
      const contribution = cur.pensionContributionEmployee + cur.pensionContributionEmployer;
      investmentGrowth += close - open - contribution;
      moneySaved += cur.pensionContributionEmployee; // employee's own money
      continue;
    }
    if (acc.type === 'StocksISA' || acc.type === 'GIA' || acc.type === 'Crypto') {
      const contribution = cur.savingsLines.filter((l) => l.accountId === acc.id).reduce((a, l) => a + l.amount, 0);
      investmentGrowth += close - open - contribution;
      moneySaved += contribution;
      continue;
    }
    if (acc.type === 'Property') {
      propertyAppreciation += close - open;
      continue;
    }
    if (acc.type === 'Mortgage') {
      // balances are negative; a rise toward zero is debt repaid.
      debtRepaid += close - open;
      continue;
    }
    if (acc.type === 'Savings' || acc.type === 'CashISA' || acc.type === 'LISA') {
      const contribution = cur.savingsLines.filter((l) => l.accountId === acc.id).reduce((a, l) => a + l.amount, 0);
      moneySaved += contribution;
      investmentGrowth += close - open - contribution; // interest earned
    }
  }
  void byId;
  const total = moneySaved + investmentGrowth + propertyAppreciation + debtRepaid;
  return {
    moneySaved,
    investmentGrowth,
    propertyAppreciation,
    debtRepaid,
    total,
    marketDidTheWork: total > 0 && moneySaved <= 0,
  };
}

function nextDayOfMonth(from: Date, day: number): Date {
  const candidate = new Date(from.getFullYear(), from.getMonth(), day);
  if (candidate >= new Date(from.getFullYear(), from.getMonth(), from.getDate())) return candidate;
  return new Date(from.getFullYear(), from.getMonth() + 1, day);
}
function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}
