import type {
  Account,
  Goal,
  MonthlySnapshot,
  Mortgage,
  MoneyLine,
  PensionRecord,
  PortableData,
  Pot,
  Property,
  RecurringTemplate,
  Settings,
  Transaction,
  ValuationEntry,
} from '@/types';
import { SCHEMA_VERSION } from '@/types';

/**
 * Seed data (§7) — the user's real figures so the app is useful the moment it
 * opens. Everything here is editable and a one-click "clear all seed data"
 * wipes it. Amounts are entered in pounds and converted to integer pence.
 */

const p = (pounds: number): number => Math.round(pounds * 100);
const uid = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
const nowISO = () => new Date().toISOString();

function stamp<T extends object>(entity: T): T & { id: string; createdAt: string; updatedAt: string } {
  const t = nowISO();
  return { id: uid(), createdAt: t, updatedAt: t, ...entity } as any;
}

// Semantic colours (§8): income green, essentials red, savings blue, pension violet.
const C = {
  current: '#3b82f6',
  savings: '#2fb67c',
  isa: '#3b82f6',
  pension: '#8b5cf6',
  credit: '#e5484d',
  crypto: '#f5a524',
  property: '#8b5cf6',
};

export function buildSeedData(deviceId: string): PortableData {
  const settings: Settings = stamp({
    dateOfBirth: '2005-03-10',
    jobTitle: 'ICT Systems Engineer',
    employer: 'Employer',
    grossAnnualSalary: p(41200),
    payday: 24,
    region: 'EnglandWalesNI',
    studentLoanPlan: 'None',
    pensionScheme: 'NetPay',
    employeeContributionPct: 0.08,
    employerContributionPct: 0.15,
    targetRetirementAge: 60,
    targetFireAge: 40,
    assumedInflationPct: 2.8,
    safeWithdrawalRatePct: 3.5,
    pensionAccessAge: 57,
    statePensionAge: 68,
    currency: 'GBP',
    theme: 'dark',
    displayMode: 'visual',
    emergencyBuffer: p(200),
    useAnnouncedSavingsTaxRates: false,
    taxpayerBand: 'basic',
    encryptionEnabled: false,
    rateAlertLeadDays: 30,
    mortgageAlertLeadDays: 180,
  });

  // ---- Accounts ----
  const revolutCurrent = stamp({
    name: 'Revolut Current', institution: 'Revolut', type: 'Current',
    isAsset: true, isLiability: false, openingBalance: p(1850),
    interestRatePct: 0, interestType: 'None', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: '', colour: C.current, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const revolutSaver = stamp({
    name: 'Revolut Boosted Saver', institution: 'Revolut', type: 'Savings',
    isAsset: true, isLiability: false, openingBalance: p(4200),
    interestRatePct: 5.0, interestType: 'Bonus', rateExpiryDate: '2026-12-04', rateAfterExpiryPct: 2.9,
    compoundingFrequency: 'Daily', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: 'Rate drops to 2.9% on 4 Dec 2026.',
    colour: C.savings, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const zopaIsa = stamp({
    name: 'Zopa Cash ISA', institution: 'Zopa', type: 'CashISA',
    isAsset: true, isLiability: false, openingBalance: p(5600),
    interestRatePct: 3.75, interestType: 'Bonus', rateExpiryDate: '2027-04-06', rateAfterExpiryPct: 3.0,
    compoundingFrequency: 'Monthly', isTaxWrapped: true, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: 'Boosted rate locked to April 2027.',
    colour: C.isa, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const t212 = stamp({
    name: 'Trading 212 S&S ISA', institution: 'Trading 212', type: 'StocksISA',
    isAsset: true, isLiability: false, openingBalance: p(7900),
    interestRatePct: 7, interestType: 'Variable', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: true, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: 'Invested — track growth via Modified Dietz.',
    colour: C.isa, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const pension = stamp({
    name: 'Workplace Pension', institution: 'Employer scheme', type: 'Pension',
    isAsset: true, isLiability: false, openingBalance: p(6000),
    interestRatePct: 7, interestType: 'Variable', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: true, includeInNetWorth: true,
    includeInLiquidNetWorth: false, parentAccountId: null, notes: 'Inaccessible until 57+.',
    colour: C.pension, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const amex = stamp({
    name: 'Amex Preferred Rewards Gold', institution: 'American Express', type: 'CreditCard',
    isAsset: false, isLiability: true, openingBalance: p(-1240),
    interestRatePct: 0, interestType: 'None', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: 'Cleared in full on the 25th.',
    colour: C.credit, archived: false,
    creditLimit: p(6200), statementDate: 2, paymentDueDate: 25,
    currentStatementBalance: p(640), pendingSpendSinceStatement: p(600),
    rewardPointsBalance: 14200, payInFullEachMonth: true,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const tsb = stamp({
    name: 'TSB Current', institution: 'TSB', type: 'Current',
    isAsset: true, isLiability: false, openingBalance: p(420),
    interestRatePct: 0, interestType: 'None', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: '', colour: C.current, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const tesco = stamp({
    name: 'Tesco Clubcard Credit Card', institution: 'Tesco Bank', type: 'CreditCard',
    isAsset: false, isLiability: true, openingBalance: p(0),
    interestRatePct: 22.9, interestType: 'Variable', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: '', colour: C.credit, archived: false,
    creditLimit: p(3000), statementDate: 15, paymentDueDate: 10,
    currentStatementBalance: 0, pendingSpendSinceStatement: 0, payInFullEachMonth: true,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const bitcoin = stamp({
    name: 'Bitcoin Round-up', institution: 'Crypto', type: 'Crypto',
    isAsset: true, isLiability: false, openingBalance: p(320),
    interestRatePct: 0, interestType: 'None', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: true, parentAccountId: null, notes: 'Round-up spare change.',
    colour: C.crypto, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const propertyAccount = stamp({
    name: 'Flat (40% share)', institution: '', type: 'Property',
    isAsset: true, isLiability: false, openingBalance: p(103200),
    interestRatePct: 0, interestType: 'None', rateExpiryDate: null, rateAfterExpiryPct: null,
    compoundingFrequency: 'Annually', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: false, parentAccountId: null, notes: 'Shared ownership.',
    colour: C.property, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const mortgageAccount = stamp({
    name: 'Mortgage', institution: 'Newbury Building Society', type: 'Mortgage',
    isAsset: false, isLiability: true, openingBalance: p(-91500),
    interestRatePct: 4.79, interestType: 'Fixed', rateExpiryDate: '2027-06-01', rateAfterExpiryPct: 7.74,
    compoundingFrequency: 'Monthly', isTaxWrapped: false, includeInNetWorth: true,
    includeInLiquidNetWorth: false, parentAccountId: null, notes: '', colour: C.credit, archived: false,
  } as Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) as Account;

  const accounts: Account[] = [
    revolutCurrent, revolutSaver, zopaIsa, t212, pension, amex, tsb, tesco, bitcoin,
    propertyAccount, mortgageAccount,
  ];

  // ---- Pots ----
  const emergencyPot = stamp({
    accountId: revolutSaver.id, name: 'Emergency Fund', purpose: 'Emergency',
    targetAmount: p(6000), targetDate: null, monthlyContribution: p(150), currentBalance: p(4200),
    colour: C.savings,
  } as Omit<Pot, 'id' | 'createdAt' | 'updatedAt'>) as Pot;

  const mastersPot = stamp({
    accountId: zopaIsa.id, name: "Master's Fees", purpose: 'SinkingFund',
    targetAmount: p(1775), targetDate: '2026-12-01', monthlyContribution: p(295), currentBalance: p(590),
    colour: C.savings,
  } as Omit<Pot, 'id' | 'createdAt' | 'updatedAt'>) as Pot;

  const btcPot = stamp({
    accountId: bitcoin.id, name: 'Bitcoin Round-up', purpose: 'General',
    targetAmount: null, targetDate: null, monthlyContribution: p(25), currentBalance: p(320),
    colour: C.crypto,
  } as Omit<Pot, 'id' | 'createdAt' | 'updatedAt'>) as Pot;

  const pots: Pot[] = [emergencyPot, mastersPot, btcPot];

  // ---- Recurring templates (mandatory bills, §7) ----
  const bills: [string, number, string][] = [
    ['Rent + service charge', 523.18, 'Housing'],
    ['Mortgage', 471.53, 'Housing'],
    ['Council tax', 222.79, 'Housing'],
    ['Groceries', 170.0, 'Food & groceries'],
    ['Gas & electric', 60.45, 'Utilities'],
    ['Football club', 30.0, 'Subscriptions'],
    ['Apple', 25.0, 'Subscriptions'],
    ['Adobe CC', 19.99, 'Subscriptions'],
    ['Claude', 18.0, 'Subscriptions'],
    ['Broadband', 16.99, 'Utilities'],
    ['Disney+', 9.99, 'Subscriptions'],
    ['Mobile', 8.0, 'Utilities'],
    ['Amazon Prime', 4.49, 'Subscriptions'],
    ['Water', 0.0, 'Utilities'],
  ];
  const recurringTemplates: RecurringTemplate[] = bills.map((b) =>
    stamp({
      name: b[0], amount: p(b[1]), category: b[2], bucket: 'Mandatory',
      accountId: revolutCurrent.id, frequency: 'Monthly', dayOfMonth: 1, dayOfWeek: null,
      startDate: '2024-06-01', endDate: null, isVariableAmount: b[2] === 'Utilities',
      estimatedAmount: p(b[1]), autoCreate: true,
    } as Omit<RecurringTemplate, 'id' | 'createdAt' | 'updatedAt'>) as RecurringTemplate,
  );

  // ---- Monthly snapshots Jan–Jun 2026 with trending balances ----
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const discretionaryByMonth = [
    { holidays: 0, shopping: 240, eatingOut: 310, family: 180, entertainment: 140, personalCare: 55, transport: 40 },
    { holidays: 120, shopping: 300, eatingOut: 340, family: 210, entertainment: 155, personalCare: 60, transport: 25 },
    { holidays: 200, shopping: 420, eatingOut: 360, family: 240, entertainment: 165, personalCare: 58, transport: 35 },
    { holidays: 535, shopping: 495, eatingOut: 376, family: 275, entertainment: 172, personalCare: 63, transport: 30 },
    { holidays: 480, shopping: 460, eatingOut: 390, family: 260, entertainment: 168, personalCare: 66, transport: 28 },
    { holidays: 300, shopping: 470, eatingOut: 372, family: 268, entertainment: 170, personalCare: 61, transport: 33 },
  ];

  const monthlySnapshots: MonthlySnapshot[] = [];
  const pensionRecords: PensionRecord[] = [];
  let pensionBal = p(4500);
  let saverBal = p(3000);
  let isaBal = p(4600);
  let t212Bal = p(6900);
  let btcBal = p(180);

  months.forEach((month, i) => {
    const d = discretionaryByMonth[i];
    const income: MoneyLine[] = [
      { label: 'Net salary', category: 'Salary', amount: p(2545.57) },
      { label: 'PIP', category: 'Benefits', amount: p(470.38) },
    ];
    const mandatoryLines: MoneyLine[] = bills.map((b) => ({
      label: b[0], category: b[2], amount: p(b[1]),
    }));
    const savingsLines: MoneyLine[] = [
      { label: 'Emergency fund', accountId: revolutSaver.id, amount: p(150) },
      { label: "Master's sinking fund", accountId: zopaIsa.id, amount: p(295) },
      { label: 'S&S ISA', accountId: t212.id, amount: p(200) },
      { label: 'Bitcoin round-up', accountId: bitcoin.id, amount: p(25) },
    ];
    const freeLines: MoneyLine[] = [
      { label: 'Holidays', category: 'Holidays', amount: p(d.holidays) },
      { label: 'Shopping', category: 'Shopping', amount: p(d.shopping) },
      { label: 'Eating out', category: 'Eating out', amount: p(d.eatingOut) },
      { label: 'Family', category: 'Gifts', amount: p(d.family) },
      { label: 'Entertainment', category: 'Entertainment', amount: p(d.entertainment) },
      { label: 'Personal care', category: 'Personal care', amount: p(d.personalCare) },
      { label: 'Transport', category: 'Transport', amount: p(d.transport) },
    ];
    const freeSpendTotal = freeLines.reduce((a, l) => a + l.amount, 0);

    // Trend balances upward with a bit of market noise on invested accounts.
    saverBal += p(150) + p(15);
    isaBal += p(295) + p(12);
    const t212Contribution = p(200);
    const t212Market = p([-40, 80, 150, -60, 210, 120][i]);
    t212Bal += t212Contribution + t212Market;
    btcBal += p(25) + p([10, -8, 22, -15, 40, 18][i]);

    const pensionEmployee = p(274.67);
    const pensionEmployer = p(515);
    const pensionOpen = pensionBal;
    const pensionMarket = p([60, 90, -40, 120, 80, 140][i]);
    pensionBal = pensionOpen + pensionEmployee + pensionEmployer + pensionMarket;

    pensionRecords.push(
      stamp({
        month, openingBalance: pensionOpen, employeeContribution: pensionEmployee,
        employerContribution: pensionEmployer, otherContribution: 0, closingBalance: pensionBal,
        contributionDay: 24,
      } as Omit<PensionRecord, 'id' | 'createdAt' | 'updatedAt'>) as PensionRecord,
    );

    monthlySnapshots.push(
      stamp({
        month, enteredOn: `${month}-24`, isComplete: true,
        incomeLines: income, mandatoryLines, savingsLines, freeLines, freeSpendTotal,
        accountBalances: [
          { accountId: revolutCurrent.id, balance: p(1600 + i * 40) },
          { accountId: revolutSaver.id, balance: saverBal },
          { accountId: zopaIsa.id, balance: isaBal },
          { accountId: t212.id, balance: t212Bal },
          { accountId: pension.id, balance: pensionBal },
          { accountId: tsb.id, balance: p(400) },
          { accountId: bitcoin.id, balance: btcBal },
          { accountId: propertyAccount.id, balance: p(103200 + i * 220) },
          { accountId: mortgageAccount.id, balance: p(-(91500 - i * 160)) },
        ],
        pensionBalance: pensionBal, pensionContributionEmployee: pensionEmployee,
        pensionContributionEmployer: pensionEmployer,
        propertyValuation: p(258000 + i * 550), mortgageBalance: p(91500 - i * 160),
        notes: '',
      } as Omit<MonthlySnapshot, 'id' | 'createdAt' | 'updatedAt'>) as MonthlySnapshot,
    );
  });

  // ---- A few live July transactions so the ledger/safe-to-spend are alive ----
  const transactions: Transaction[] = [
    txn('2026-07-02', -p(52.4), 'Spend', 'Eating out', 'Free', 'Dishoom', revolutCurrent.id),
    txn('2026-07-05', -p(128.99), 'Spend', 'Shopping', 'Free', 'Uniqlo', amex.id),
    txn('2026-07-08', -p(64.2), 'Spend', 'Food & groceries', 'Mandatory', 'Tesco', amex.id),
    txn('2026-07-09', -p(18.0), 'Spend', 'Subscriptions', 'Mandatory', 'Claude', revolutCurrent.id),
    txn('2026-07-11', -p(42.5), 'Spend', 'Transport', 'Free', 'Trainline', amex.id),
    txn('2026-07-14', p(35.0), 'Refund', 'Shopping', 'Free', 'ASOS refund', amex.id),
    reimbursableTxn('2026-07-15', -p(90.0), 'Eating out', 'Dinner (split)', amex.id, p(60)),
  ];

  // ---- Property + mortgage + valuations ----
  const property: Property = stamp({
    address: 'Shared-ownership flat',
    purchaseDate: '2024-06-01', purchasePrice: p(100000), fullMarketValueAtPurchase: p(250000),
    currentValuation: p(258000), valuationDate: '2026-06-24', isSharedOwnership: true,
    ownedSharePct: 40, sharedOwnershipLeaseModel: 'NewModel2021to2026',
    monthlyRentOnUnownedShare: p(360), monthlyServiceCharge: p(163.18), groundRent: 0,
    estimatedSellingCostsPct: 2.5,
  } as Omit<Property, 'id' | 'createdAt' | 'updatedAt'>) as Property;

  const mortgage: Mortgage = stamp({
    propertyId: property.id, lender: 'Newbury Building Society', originalLoanAmount: p(95000),
    currentBalance: p(91500), interestRatePct: 4.79, rateType: 'Fixed',
    fixedRateEndDate: '2027-06-01', revertRatePct: 7.74, termMonthsRemaining: 336,
    monthlyPayment: p(471.53), repaymentType: 'Repayment', overpaymentAllowancePctPerYear: 10,
    overpaymentsThisYear: 0, earlyRepaymentChargePct: 3,
  } as Omit<Mortgage, 'id' | 'createdAt' | 'updatedAt'>) as Mortgage;

  const valuations: ValuationEntry[] = months.map((month, i) =>
    stamp({
      propertyId: property.id, date: `${month}-24`,
      valuation: p(258000 + i * 550), mortgageBalance: p(91500 - i * 160),
    } as Omit<ValuationEntry, 'id' | 'createdAt' | 'updatedAt'>) as ValuationEntry,
  );

  const goals: Goal[] = [
    stamp({
      name: 'House deposit / staircase to 50%', targetAmount: p(25000), targetDate: '2028-06-01',
      linkedAccountIds: [zopaIsa.id, revolutSaver.id], colour: C.savings,
    } as Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>) as Goal,
    stamp({
      name: 'FIRE bridge pot', targetAmount: p(340000), targetDate: '2044-01-01',
      linkedAccountIds: [t212.id], colour: C.pension,
    } as Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>) as Goal,
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    lastModifiedISO: nowISO(),
    revision: 1,
    deviceId,
    settings,
    accounts,
    pots,
    transactions,
    recurringTemplates,
    monthlySnapshots,
    pensionRecords,
    properties: [property],
    mortgages: [mortgage],
    goals,
    valuations,
    reminders: [],
    eventMarkers: [
      stamp({ month: '2024-06', label: 'Bought flat' } as any),
    ],
  };
}

function txn(
  date: string, amount: number, type: Transaction['type'], category: string,
  bucket: Transaction['bucket'], merchant: string, accountId: string,
): Transaction {
  return stamp({
    date, amount, type, fromAccountId: amount < 0 ? accountId : null,
    toAccountId: amount > 0 ? accountId : null, category, subcategory: '', merchant,
    description: '', bucket, isReimbursable: false, reimbursedAmount: 0, reimbursedDate: null,
    linkedTransactionId: null, tags: [], isRecurring: false, recurringTemplateId: null, notes: '',
  } as Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) as Transaction;
}

function reimbursableTxn(
  date: string, amount: number, category: string, merchant: string, accountId: string,
  reimbursedAmount: number,
): Transaction {
  return stamp({
    date, amount, type: 'Spend', fromAccountId: accountId, toAccountId: null, category,
    subcategory: '', merchant, description: 'Split with friends', bucket: 'Free',
    isReimbursable: true, reimbursedAmount, reimbursedDate: null, reimbursedBy: 'Friends',
    linkedTransactionId: null, tags: ['split'], isRecurring: false, recurringTemplateId: null, notes: '',
  } as Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) as Transaction;
}
