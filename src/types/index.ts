/**
 * The data model (§3). Every entity has id/createdAt/updatedAt. All money is an
 * integer number of pence (see src/lib/finance/money.ts). Pounds appear only at
 * the render layer.
 */
import type { Pence } from '@/lib/finance/money';
import type { PensionScheme, StudentLoanPlan } from '@/lib/finance/payslip';
import type { TaxRegion } from '@/lib/finance/constants';
import type { LeaseModel } from '@/lib/finance/property';

export interface BaseEntity {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type ThemeName = 'dark' | 'light';
export type DisplayMode = 'visual' | 'numbers';

// ---- Settings / Profile ----
export interface Settings extends BaseEntity {
  dateOfBirth: string; // ISO date
  jobTitle: string;
  employer: string;
  grossAnnualSalary: Pence;
  payday: number; // day-of-month, default 24
  region: TaxRegion;
  studentLoanPlan: StudentLoanPlan;
  pensionScheme: PensionScheme;
  employeeContributionPct: number; // fraction, 0.08 = 8%
  employerContributionPct: number; // fraction, 0.15 = 15%
  targetRetirementAge: number;
  targetFireAge: number; // default 40
  assumedInflationPct: number; // default 2.8
  safeWithdrawalRatePct: number; // default 3.5
  pensionAccessAge: number; // default 57, legislated to rise
  statePensionAge: number; // default 68
  currency: 'GBP';
  theme: ThemeName;
  displayMode: DisplayMode;
  emergencyBuffer: Pence; // safe-to-spend buffer, default £200
  useAnnouncedSavingsTaxRates: boolean; // 22/42/47 toggle
  taxpayerBand: 'basic' | 'higher' | 'additional';
  encryptionEnabled: boolean;
  rateAlertLeadDays: number; // default 30
  mortgageAlertLeadDays: number; // default 180
}

// ---- Account ----
export type AccountType =
  | 'Current'
  | 'Savings'
  | 'CashISA'
  | 'StocksISA'
  | 'LISA'
  | 'GIA'
  | 'Pension'
  | 'CreditCard'
  | 'Mortgage'
  | 'Property'
  | 'Crypto'
  | 'Pot'
  | 'Cash'
  | 'Other';

export type InterestType = 'Fixed' | 'Variable' | 'Bonus' | 'None';
export type CompoundingFrequency = 'Daily' | 'Monthly' | 'Annually';

export interface Account extends BaseEntity {
  name: string;
  institution: string;
  type: AccountType;
  isAsset: boolean;
  isLiability: boolean;
  openingBalance: Pence;
  interestRatePct: number;
  interestType: InterestType;
  rateExpiryDate: string | null;
  rateAfterExpiryPct: number | null;
  compoundingFrequency: CompoundingFrequency;
  isTaxWrapped: boolean;
  includeInNetWorth: boolean;
  includeInLiquidNetWorth: boolean;
  parentAccountId: string | null;
  notes: string;
  colour: string;
  archived: boolean;
  // Credit-card-specific (§3 CreditCard)
  creditLimit?: Pence;
  statementDate?: number;
  paymentDueDate?: number;
  currentStatementBalance?: Pence;
  pendingSpendSinceStatement?: Pence;
  rewardPointsBalance?: number;
  payInFullEachMonth?: boolean;
}

// ---- Pot ----
export type PotPurpose = 'Emergency' | 'SinkingFund' | 'Goal' | 'General';
export interface Pot extends BaseEntity {
  accountId: string;
  name: string;
  purpose: PotPurpose;
  targetAmount: Pence | null;
  targetDate: string | null;
  monthlyContribution: Pence;
  currentBalance: Pence;
  colour?: string;
}

// ---- Transaction ----
export type TransactionType =
  | 'Spend'
  | 'Income'
  | 'Transfer'
  | 'InterestEarned'
  | 'Fee'
  | 'Refund'
  | 'Adjustment';

export type Bucket = 'Mandatory' | 'Savings' | 'Free';

export interface SplitLine {
  category: string;
  subcategory?: string;
  amount: Pence;
  bucket: Bucket;
}

export interface Transaction extends BaseEntity {
  date: string; // ISO date
  amount: Pence; // signed
  type: TransactionType;
  fromAccountId: string | null;
  toAccountId: string | null;
  category: string;
  subcategory: string;
  merchant: string;
  description: string;
  bucket: Bucket;
  isReimbursable: boolean;
  reimbursedAmount: Pence;
  reimbursedDate: string | null;
  reimbursedBy?: string;
  linkedTransactionId: string | null;
  tags: string[];
  isRecurring: boolean;
  recurringTemplateId: string | null;
  notes: string;
  splits?: SplitLine[];
  receiptBase64?: string; // compressed
}

// ---- RecurringTemplate ----
export type RecurringFrequency =
  | 'Weekly'
  | 'Fortnightly'
  | 'FourWeekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Annually';

export interface RecurringTemplate extends BaseEntity {
  name: string;
  amount: Pence;
  category: string;
  subcategory?: string;
  bucket: Bucket;
  accountId: string | null;
  frequency: RecurringFrequency;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  startDate: string;
  endDate: string | null;
  isVariableAmount: boolean;
  estimatedAmount: Pence;
  autoCreate: boolean;
}

// ---- MonthlySnapshot ----
export interface MoneyLine {
  label: string;
  category?: string;
  subcategory?: string;
  amount: Pence;
  accountId?: string;
}
export interface AccountBalanceEntry {
  accountId: string;
  balance: Pence;
}
export interface MonthlySnapshot extends BaseEntity {
  month: string; // YYYY-MM
  enteredOn: string | null;
  isComplete: boolean;
  incomeLines: MoneyLine[];
  mandatoryLines: MoneyLine[];
  savingsLines: MoneyLine[];
  freeLines: MoneyLine[];
  freeSpendTotal: Pence;
  accountBalances: AccountBalanceEntry[];
  pensionBalance: Pence;
  pensionContributionEmployee: Pence;
  pensionContributionEmployer: Pence;
  propertyValuation: Pence | null;
  mortgageBalance: Pence | null;
  notes: string;
}

// ---- PensionRecord ----
export interface PensionRecord extends BaseEntity {
  month: string;
  openingBalance: Pence;
  employeeContribution: Pence;
  employerContribution: Pence;
  otherContribution: Pence;
  closingBalance: Pence;
  contributionDay: number | null;
}

// ---- Property ----
export interface Property extends BaseEntity {
  address: string;
  purchaseDate: string;
  purchasePrice: Pence;
  fullMarketValueAtPurchase: Pence;
  currentValuation: Pence;
  valuationDate: string;
  isSharedOwnership: boolean;
  ownedSharePct: number;
  sharedOwnershipLeaseModel: LeaseModel;
  monthlyRentOnUnownedShare: Pence;
  monthlyServiceCharge: Pence;
  groundRent: Pence;
  estimatedSellingCostsPct: number;
}

// ---- Mortgage ----
export type MortgageRateType = 'Fixed' | 'Tracker' | 'Variable' | 'Discount';
export type RepaymentType = 'Repayment' | 'InterestOnly';
export interface Mortgage extends BaseEntity {
  propertyId: string;
  lender: string;
  originalLoanAmount: Pence;
  currentBalance: Pence;
  interestRatePct: number;
  rateType: MortgageRateType;
  fixedRateEndDate: string | null;
  revertRatePct: number;
  termMonthsRemaining: number;
  monthlyPayment: Pence;
  repaymentType: RepaymentType;
  overpaymentAllowancePctPerYear: number;
  overpaymentsThisYear: Pence;
  earlyRepaymentChargePct: number;
}

// ---- Goal ----
export interface Goal extends BaseEntity {
  name: string;
  targetAmount: Pence;
  targetDate: string;
  linkedAccountIds: string[];
  colour?: string;
}

// ---- Valuation history ----
export interface ValuationEntry extends BaseEntity {
  propertyId: string;
  date: string;
  valuation: Pence;
  mortgageBalance: Pence;
}

// ---- Custom alerts / event markers ----
export interface CustomReminder extends BaseEntity {
  title: string;
  date: string;
  detail: string;
  recurring: boolean;
}
export interface EventMarker extends BaseEntity {
  month: string;
  label: string;
}

// ---- The complete portable data file (§2 sync) ----
export interface PortableData {
  schemaVersion: number;
  lastModifiedISO: string;
  revision: number;
  deviceId: string;
  settings: Settings;
  accounts: Account[];
  pots: Pot[];
  transactions: Transaction[];
  recurringTemplates: RecurringTemplate[];
  monthlySnapshots: MonthlySnapshot[];
  pensionRecords: PensionRecord[];
  properties: Property[];
  mortgages: Mortgage[];
  goals: Goal[];
  valuations: ValuationEntry[];
  reminders: CustomReminder[];
  eventMarkers: EventMarker[];
}

export type EntityCollectionKey = Exclude<
  keyof PortableData,
  'schemaVersion' | 'lastModifiedISO' | 'revision' | 'deviceId' | 'settings'
>;

export const SCHEMA_VERSION = 1;
