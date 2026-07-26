/**
 * The whole data model — three entities, no more (by design).
 * All money is an integer number of pence. Pounds appear only at render.
 */

export type Pence = number;

export type AccountType =
  | 'Current'
  | 'Savings'
  | 'CashISA'
  | 'StocksISA'
  | 'Pension'
  | 'CreditCard'
  | 'Property'
  | 'Mortgage'
  | 'Crypto';

export type ThemeName = 'dark' | 'light';
export type DisplayMode = 'visual' | 'numbers';

/** A named money line — used for planned/actual income, essentials, savings. */
export interface LineItem {
  label: string;
  amount: Pence;
  accountId?: string; // for savings lines that target a pot/account
}

export interface Settings {
  grossAnnualSalary: Pence;
  payday: number; // day of month
  pensionEmployeePct: number; // fraction, 0.08 = 8%
  pensionEmployerPct: number; // fraction, 0.15 = 15%
  dateOfBirth: string; // ISO date
  includePipInBudget: boolean;
  inflationPct: number; // default 2.8
  plannedEssentials: LineItem[];
  plannedSavings: LineItem[];
  plannedMastersFund: Pence; // the Master's sinking fund line
  plannedFunMoney: Pence;
  theme: ThemeName;
  displayMode: DisplayMode;
}

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  balance: Pence; // signed: liabilities negative
  interestRatePct: number;
  rateExpiryDate?: string | null;
  rateAfterExpiryPct?: number | null;
  includeInNetWorth: boolean;
  isLiquid: boolean;
  isPension: boolean;
  isProperty: boolean;
  colour: string;
  archived: boolean;
}

export interface AccountBalance {
  accountId: string;
  balance: Pence;
}

export interface MonthEntry {
  month: string; // YYYY-MM
  isComplete: boolean;
  income: LineItem[];
  essentials: LineItem[];
  savings: LineItem[];
  mastersFund: Pence;
  funMoneyTotal: Pence;
  funMoneyNote?: string;
  accountBalances: AccountBalance[];
  pensionBalance: Pence;
  notes: string;
}

/** The portable JSON file (sync). */
export interface PortableData {
  schemaVersion: number;
  lastModifiedISO: string;
  revision: number;
  deviceId: string;
  settings: Settings;
  accounts: Account[];
  months: MonthEntry[];
}

export const SCHEMA_VERSION = 2;
