import {
  CONSTANTS,
  INCOME_TAX_BANDS,
  type TaxBand,
  type TaxRegion,
} from './constants';
import { applyRate, clampNonNegative, roundPence, type Pence } from './money';

/**
 * Income tax and National Insurance (§4.1).
 *
 * All amounts are annual, in pence. Functions are pure and take explicit
 * overrides so Settings can drive them; defaults come from CONSTANTS.
 */

export interface PersonalAllowanceOptions {
  basePersonalAllowance?: Pence;
  taperThreshold?: Pence;
}

/**
 * Personal allowance after the £1-per-£2 taper above £100k (§4.1).
 * `adjustedNetIncome` should already reflect gross-reducing pension methods.
 */
export function computePersonalAllowance(
  adjustedNetIncome: Pence,
  opts: PersonalAllowanceOptions = {},
): Pence {
  const base = opts.basePersonalAllowance ?? CONSTANTS.personalAllowance;
  const threshold = opts.taperThreshold ?? CONSTANTS.paTaperThreshold;
  if (adjustedNetIncome <= threshold) return base;
  // Reduce £1 for every £2 above the threshold.
  const reduction = roundPence((adjustedNetIncome - threshold) / 2);
  return clampNonNegative(base - reduction);
}

export interface IncomeTaxBreakdown {
  total: Pence;
  bands: { label: string; rate: number; taxable: Pence; tax: Pence }[];
  taxableIncome: Pence;
  personalAllowance: Pence;
}

/**
 * Income tax on `taxableIncome` (income already net of personal allowance)
 * using the given bands. Bands' `upTo` are measured on taxable income.
 */
export function taxOnTaxableIncome(
  taxableIncome: Pence,
  bands: TaxBand[],
): { total: Pence; bands: IncomeTaxBreakdown['bands'] } {
  let remaining = clampNonNegative(taxableIncome);
  let prev = 0;
  let total = 0;
  const rows: IncomeTaxBreakdown['bands'] = [];
  for (const band of bands) {
    if (remaining <= 0) {
      rows.push({ label: band.label, rate: band.rate, taxable: 0, tax: 0 });
      continue;
    }
    const width = band.upTo === null ? remaining : Math.min(remaining, band.upTo - prev);
    const portion = clampNonNegative(width);
    const tax = applyRate(portion, band.rate);
    total += tax;
    rows.push({ label: band.label, rate: band.rate, taxable: portion, tax });
    remaining -= portion;
    prev = band.upTo ?? prev;
  }
  return { total, bands: rows };
}

export interface IncomeTaxOptions {
  region?: TaxRegion;
  bands?: TaxBand[];
  basePersonalAllowance?: Pence;
  taperThreshold?: Pence;
  /** Income used for PA taper if different from taxable base (rare). */
  adjustedNetIncome?: Pence;
}

/**
 * Full annual income-tax calculation from gross taxable pay.
 * `grossTaxable` = pay counted for income tax (already reduced by net-pay /
 * salary-sacrifice pension contributions where applicable).
 */
export function computeIncomeTax(
  grossTaxable: Pence,
  opts: IncomeTaxOptions = {},
): IncomeTaxBreakdown {
  const region = opts.region ?? 'EnglandWalesNI';
  const bands = opts.bands ?? INCOME_TAX_BANDS[region];
  const basePa = opts.basePersonalAllowance ?? CONSTANTS.personalAllowance;
  const pa = computePersonalAllowance(opts.adjustedNetIncome ?? grossTaxable, {
    basePersonalAllowance: opts.basePersonalAllowance,
    taperThreshold: opts.taperThreshold,
  });
  // The additional/top-rate threshold (£125,140) is fixed on TOTAL income, so
  // in taxable-income terms it moves up as the PA tapers away. Band `upTo`
  // values are authored assuming the FULL PA, so shift the additional-rate
  // boundary (the second-to-last band's upper edge) by (basePA − actualPA).
  // Lower boundaries are fixed taxable widths and never shift. This is what
  // produces the well-known 60% effective band between £100k and £125,140.
  const paShift = basePa - pa;
  const effectiveBands =
    paShift > 0 && bands.length >= 2
      ? bands.map((b, idx) =>
          idx === bands.length - 2 && b.upTo !== null
            ? { ...b, upTo: b.upTo + paShift }
            : b,
        )
      : bands;
  const taxableIncome = clampNonNegative(grossTaxable - pa);
  const { total, bands: rows } = taxOnTaxableIncome(taxableIncome, effectiveBands);
  return { total, bands: rows, taxableIncome, personalAllowance: pa };
}

export interface NiOptions {
  primaryThreshold?: Pence;
  upperEarningsLimit?: Pence;
  mainRate?: number;
  upperRate?: number;
}

/** Employee (Class 1) National Insurance for the year. NI ignores the PA. */
export function computeEmployeeNI(niableEarnings: Pence, opts: NiOptions = {}): Pence {
  const pt = opts.primaryThreshold ?? CONSTANTS.niPrimaryThreshold;
  const uel = opts.upperEarningsLimit ?? CONSTANTS.niUpperEarningsLimit;
  const main = opts.mainRate ?? CONSTANTS.niMainRate;
  const upper = opts.upperRate ?? CONSTANTS.niUpperRate;
  const mainBand = clampNonNegative(Math.min(niableEarnings, uel) - pt);
  const upperBand = clampNonNegative(niableEarnings - uel);
  return applyRate(mainBand, main) + applyRate(upperBand, upper);
}

/** Employer NI — informational only, for total employment cost (§4.1). */
export function computeEmployerNI(
  earnings: Pence,
  opts: { threshold?: Pence; rate?: number } = {},
): Pence {
  const threshold = opts.threshold ?? CONSTANTS.employerNiThreshold;
  const rate = opts.rate ?? CONSTANTS.employerNiRate;
  return applyRate(clampNonNegative(earnings - threshold), rate);
}
