import type { Account, LineItem, MonthEntry, PortableData, Settings } from '@/types';
import { SCHEMA_VERSION } from '@/types';

/** Seed data from the user's real figures. Everything is editable. */

const p = (pounds: number) => Math.round(pounds * 100);
const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

// Semantic colours: income green, savings blue, pension violet, essentials red, fun amber.
const C = { current: '#3b82f6', savings: '#2fb67c', isa: '#3b82f6', pension: '#8b5cf6', credit: '#e5484d', property: '#8b5cf6' };

const ESSENTIALS: [string, number][] = [
  ['Rent + service charge (Thrive)', 523.18],
  ['Mortgage (Nationwide)', 471.53],
  ['Council tax (Band E, provisional)', 221.79],
  ['Groceries', 170.0],
  ['Fuse gas + electric', 70.0],
  ['Football (Mondays)', 30.0],
  ['Adobe CC', 19.99],
  ['Hyperoptic broadband', 20.0],
  ['Claude Pro', 18.0],
  ['iCloud 2TB', 9.99],
  ['Disney+', 9.99],
  ['Smarty mobile', 8.0],
  ['Amazon Prime', 4.49],
  ['Thames Water (in dispute)', 0.0],
];

export function buildSeed(deviceId: string): PortableData {
  const acc = (a: Partial<Account> & Pick<Account, 'name' | 'type' | 'balance'>): Account => ({
    id: uid(),
    institution: '',
    interestRatePct: 0,
    rateExpiryDate: null,
    rateAfterExpiryPct: null,
    includeInNetWorth: true,
    isLiquid: true,
    isPension: false,
    isProperty: false,
    colour: C.savings,
    archived: false,
    ...a,
  });

  const revolutCurrent = acc({ name: 'Revolut Current', institution: 'Revolut', type: 'Current', balance: p(1600), colour: C.current });
  const revolutSaver = acc({ name: 'Revolut Boosted Saver', institution: 'Revolut', type: 'Savings', balance: p(4200), interestRatePct: 5.0, rateExpiryDate: '2026-12-04', rateAfterExpiryPct: 2.9, colour: C.savings });
  const revolutIsa = acc({ name: 'Revolut ISA pot', institution: 'Revolut', type: 'CashISA', balance: p(900), interestRatePct: 4.85, colour: C.isa });
  const zopaIsa = acc({ name: 'ZOPA Cash ISA', institution: 'ZOPA', type: 'CashISA', balance: p(5600), interestRatePct: 3.75, rateExpiryDate: '2027-04-06', rateAfterExpiryPct: 3.0, colour: C.isa });
  const zopa7 = acc({ name: 'ZOPA 7% pot', institution: 'ZOPA', type: 'Savings', balance: p(2400), interestRatePct: 7.0, colour: C.savings });
  const jpm = acc({ name: 'JPMorgan S&S ISA', institution: 'JPMorgan', type: 'StocksISA', balance: p(1800), interestRatePct: 7, colour: C.isa });
  const t212 = acc({ name: 'Trading 212 S&S ISA', institution: 'Trading 212', type: 'StocksISA', balance: p(7900), interestRatePct: 7, colour: C.isa });
  const funFreedom = acc({ name: 'Fun + freedom savings', institution: 'Revolut', type: 'Savings', balance: p(600), interestRatePct: 4.0, colour: C.savings });
  const holiday = acc({ name: 'Holiday savings pot', institution: 'Revolut', type: 'Savings', balance: p(450), interestRatePct: 4.0, colour: C.savings });
  const masters = acc({ name: "Master's fund", institution: 'ZOPA', type: 'Savings', balance: p(590), interestRatePct: 4.0, colour: C.savings });
  const pension = acc({ name: 'Workplace Pension', institution: 'Employer', type: 'Pension', balance: p(6000), interestRatePct: 7, isPension: true, isLiquid: false, colour: C.pension });
  const amex = acc({ name: 'Amex Preferred Rewards Gold', institution: 'American Express', type: 'CreditCard', balance: p(-420), includeInNetWorth: true, colour: C.credit });
  const tsb = acc({ name: 'TSB Current', institution: 'TSB', type: 'Current', balance: p(400), colour: C.current });
  const flat = acc({ name: 'Flat (40% share)', institution: '', type: 'Property', balance: p(103200), isProperty: true, isLiquid: false, colour: C.property });
  const mortgage = acc({ name: 'Mortgage', institution: 'Nationwide', type: 'Mortgage', balance: p(-91500), isLiquid: false, colour: C.credit });

  const accounts = [revolutCurrent, revolutSaver, revolutIsa, zopaIsa, zopa7, jpm, t212, funFreedom, holiday, masters, pension, amex, tsb, flat, mortgage];

  const plannedSavings: LineItem[] = [
    { label: 'ZOPA 7% pot', amount: p(300), accountId: zopa7.id },
    { label: 'JPMorgan S&S ISA', amount: p(150), accountId: jpm.id },
    { label: 'Revolut ISA saving pot', amount: p(100), accountId: revolutIsa.id },
    { label: 'Fun + freedom savings', amount: p(75), accountId: funFreedom.id },
    { label: 'Holiday savings pot', amount: p(50), accountId: holiday.id },
  ];

  const settings: Settings = {
    grossAnnualSalary: p(41200),
    payday: 24,
    pensionEmployeePct: 0.08,
    pensionEmployerPct: 0.15,
    dateOfBirth: '2005-03-10',
    includePipInBudget: true,
    inflationPct: 2.8,
    plannedEssentials: ESSENTIALS.map(([label, amount]) => ({ label, amount: p(amount) })),
    plannedSavings,
    plannedMastersFund: p(296),
    plannedFunMoney: p(468.04),
    theme: 'dark',
    displayMode: 'visual',
  };

  // Six months of history so the charts and rolling averages have data.
  // Fun money actuals are deliberately far above the £468 plan — the reality.
  const monthsList = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const funActual = [1600, 1450, 1900, 1700, 1520, 1340];
  const savingsActual = [675, 500, 300, 675, 600, 675];
  const essentialsWobble = [1576.96, 1590, 1560, 1576.96, 1601, 1576.96];

  let pensionBal = p(4600);
  const balancesTrack: Record<string, number> = Object.fromEntries(accounts.map((a) => [a.id, a.balance]));
  // rewind investment/savings balances to the start so they grow forward
  balancesTrack[revolutSaver.id] = p(3300);
  balancesTrack[zopa7.id] = p(900);
  balancesTrack[jpm.id] = p(900);
  balancesTrack[t212.id] = p(6900);

  const months: MonthEntry[] = monthsList.map((month, i) => {
    const savingsThis = savingsActual[i];
    // Grow savings/investment accounts by their contributions + a little market.
    balancesTrack[zopa7.id] += p(300) + p(14);
    balancesTrack[jpm.id] += p(150) + p([-20, 40, 70, -30, 90, 55][i]);
    balancesTrack[t212.id] += p(0) + p([-40, 80, 150, -60, 210, 120][i]);
    balancesTrack[revolutSaver.id] += p(120);
    balancesTrack[revolutIsa.id] += p(100);
    balancesTrack[funFreedom.id] += p(75);
    balancesTrack[holiday.id] += p(50);
    balancesTrack[masters.id] += p(296);
    balancesTrack[flat.id] += p(90);
    balancesTrack[mortgage.id] += p(160);
    const pensionOpen = pensionBal;
    pensionBal = pensionOpen + p(274.67 + 515) + p([60, 90, -40, 120, 80, 140][i]);
    balancesTrack[pension.id] = pensionBal;

    const savingsLines: LineItem[] = plannedSavings.map((s, idx) => ({
      label: s.label,
      accountId: s.accountId,
      amount: p([savingsThis * 0.45, savingsThis * 0.22, savingsThis * 0.15, savingsThis * 0.11, savingsThis * 0.07][idx]),
    }));

    return {
      month,
      isComplete: true,
      income: [
        { label: 'Net salary', amount: p(2545.57) },
        { label: 'PIP', amount: p(470) },
      ],
      essentials: ESSENTIALS.map(([label, amount], idx) => ({
        label,
        amount: idx === 4 ? p(essentialsWobble[i] - (1576.96 - 70)) : p(amount),
      })),
      savings: savingsLines,
      mastersFund: p(296),
      funMoneyTotal: p(funActual[i]),
      funMoneyNote: '',
      accountBalances: accounts.map((a) => ({ accountId: a.id, balance: balancesTrack[a.id] })),
      pensionBalance: pensionBal,
      notes: '',
    };
  });

  // Point account.balance at the latest month's closing balances.
  const latest = months[months.length - 1];
  for (const a of accounts) {
    const b = latest.accountBalances.find((x) => x.accountId === a.id);
    if (b) a.balance = b.balance;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    lastModifiedISO: new Date().toISOString(),
    revision: 1,
    deviceId,
    settings,
    accounts,
    months,
  };
}
