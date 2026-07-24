/**
 * UK financial constants — 2026/27 tax year.
 *
 * ⚠️  REVIEW EVERY APRIL.  These are legislated figures that change at each
 * tax-year boundary (6 April) and in Budgets. Each value below is mirrored in
 * Settings and is overridable there — nothing here is hard-wired into the
 * engine; the engine functions take these as parameters with these as defaults.
 *
 * Source: HMRC / GOV.UK published rates and announced changes as of the
 * LAST_VERIFIED date. Always re-check against gov.uk before relying on a figure.
 *
 * All monetary thresholds are expressed in **pence** (integer) to match the
 * rest of the app.
 */

export const LAST_VERIFIED = '2026-07-24';
export const SOURCE_NOTE =
  'HMRC/GOV.UK published 2026/27 rates plus announced future changes. Verify at gov.uk each April.';

const P = (pounds: number) => Math.round(pounds * 100);

export type TaxRegion = 'EnglandWalesNI' | 'Scotland';

export interface TaxBand {
  /** Upper threshold of this band in pence; null = no upper bound. */
  upTo: number | null;
  /** Marginal rate as a fraction (0.20 = 20%). */
  rate: number;
  label: string;
}

/** Income-tax bands measured on taxable income (after personal allowance). */
export const INCOME_TAX_BANDS: Record<TaxRegion, TaxBand[]> = {
  EnglandWalesNI: [
    { upTo: P(37700), rate: 0.2, label: 'Basic rate' }, // £12,570–£50,270
    { upTo: P(112570), rate: 0.4, label: 'Higher rate' }, // to £125,140
    { upTo: null, rate: 0.45, label: 'Additional rate' },
  ],
  // Scottish bands 2026/27 (measured on taxable income above the PA).
  Scotland: [
    { upTo: P(2827), rate: 0.19, label: 'Starter rate' },
    { upTo: P(14921), rate: 0.2, label: 'Basic rate' },
    { upTo: P(31092), rate: 0.21, label: 'Intermediate rate' },
    { upTo: P(62430), rate: 0.42, label: 'Higher rate' },
    { upTo: P(112570), rate: 0.45, label: 'Advanced rate' },
    { upTo: null, rate: 0.48, label: 'Top rate' },
  ],
};

export const CONSTANTS = {
  taxYearStartMonth: 4, // April
  taxYearStartDay: 6,

  personalAllowance: P(12570), // frozen to 2030/31
  paTaperThreshold: P(100000), // PA reduced £1 per £2 above this
  paTaperFloor: P(125140), // PA fully gone at/above this

  // National Insurance (Class 1 employee), annual thresholds.
  niPrimaryThreshold: P(12570),
  niUpperEarningsLimit: P(50270),
  niMainRate: 0.08,
  niUpperRate: 0.02,

  // Employer NI — informational (total employment cost only).
  employerNiThreshold: P(5000),
  employerNiRate: 0.15,

  // ISA
  isaAllowance: P(20000),
  cashIsaAllowanceUnder65From2027: P(12000), // from 6 Apr 2027
  lisaAnnualLimit: P(4000),
  lisaBonusRate: 0.25,
  juniorIsaAllowance: P(9000),

  // Pension
  pensionAnnualAllowance: P(60000),
  pensionCarryForwardYears: 3,
  taperedAaMinimum: P(10000),
  taperedAaAdjustedIncomeThreshold: P(260000),
  salarySacrificeEmployerNiCap: P(2000), // NI exemption cap from Apr 2029

  // Personal Savings Allowance by taxpayer band.
  psaBasic: P(1000),
  psaHigher: P(500),
  psaAdditional: 0,

  // Savings-interest tax. Default current rates; toggle for announced increase.
  savingsTaxRatesCurrent: { basic: 0.2, higher: 0.4, additional: 0.45 },
  savingsTaxRatesAnnounced: { basic: 0.22, higher: 0.42, additional: 0.47 }, // verify effective date

  // Dividends
  dividendAllowance: P(500),
  dividendRates: { basic: 0.1075, higher: 0.3575, additional: 0.3935 },

  // Capital Gains Tax
  cgtAnnualExemption: P(3000),
  cgtRates: { basic: 0.18, higher: 0.24 },

  // Macro
  baseRate: 3.75, // BoE base rate (held), percent
  cpiInflationPct: 2.8,
  bestEasyAccessRatePct: 5.0,

  // Pensions / retirement ages
  normalMinimumPensionAge: 57, // from April 2028, legislated to rise
  statePensionAge: 68,

  // Projection scenario defaults (equities), percent
  scenarioPessimisticPct: 3,
  scenarioExpectedPct: 7,
  scenarioOptimisticPct: 10,
} as const;

/**
 * Dated future changes surfaced as warnings in the UI (see §4.6 / §5.9).
 * Kept as data so the alert engine can compare against `today`.
 */
export interface DatedChange {
  effectiveFrom: string; // ISO date
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'opportunity';
}

export const DATED_CHANGES: DatedChange[] = [
  {
    effectiveFrom: '2027-04-06',
    title: 'Cash ISA limit falls for under-65s',
    detail:
      'From 6 April 2027 the Cash ISA limit for under-65s drops from £20,000 to £12,000. 2026/27 is the last full-allowance year — use it or lose it.',
    severity: 'warning',
  },
  {
    effectiveFrom: '2027-04-06',
    title: 'S&S → Cash ISA transfers restricted',
    detail:
      'From 6 April 2027 under-65s can no longer transfer from Stocks & Shares / Innovative Finance ISAs into Cash ISAs.',
    severity: 'info',
  },
  {
    effectiveFrom: '2028-04-06',
    title: 'LISA replaced — time-limited opportunity',
    detail:
      'From April 2028 the Lifetime ISA is replaced by a first-time-buyer-only product. Existing holders may keep contributing indefinitely, so opening/funding one before then preserves the option.',
    severity: 'opportunity',
  },
  {
    effectiveFrom: '2028-04-06',
    title: 'Minimum pension access age rises to 57',
    detail:
      'Normal minimum pension age rises from 55 to 57 in April 2028, and is legislated to keep rising. Your accessible-at date may be later than 57 by the time you retire.',
    severity: 'info',
  },
  {
    effectiveFrom: '2029-04-06',
    title: 'Salary-sacrifice pension NI cap',
    detail:
      'From April 2029, employer pension contributions via salary sacrifice above £2,000/year lose their NI exemption.',
    severity: 'info',
  },
];

export type ConstantsShape = typeof CONSTANTS;
