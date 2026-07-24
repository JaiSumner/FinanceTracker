import { Decimal, roundPence, type Pence } from './money';

/**
 * Compound projections (§4.4).
 *
 * `futureValue` is the exact closed-form used in unit tests. `projectSeries`
 * simulates month-by-month so we can chart contributions-vs-growth, mark the
 * crossover, and step the rate down on a known rate-expiry date (§5.5) — a
 * thing other tools get wrong by assuming the headline rate forever.
 */

export type ContributionTiming = 'start' | 'end'; // annuity-due vs ordinary

export interface FutureValueInput {
  principal: Pence;
  /** Contribution per compounding period (pence). */
  pmt: Pence;
  /** Annual rate as a decimal (0.07 = 7%). */
  annualRate: number;
  years: number;
  compoundingPerYear?: number;
  timing?: ContributionTiming;
}

/**
 * FV = P(1+r/n)^(nt) + PMT[((1+r/n)^(nt) − 1)/(r/n)]  (§4.4)
 * Guards r = 0 → P + PMT × periods. Annuity-due multiplies the annuity by (1+i).
 */
export function futureValue({
  principal,
  pmt,
  annualRate,
  years,
  compoundingPerYear = 12,
  timing = 'end',
}: FutureValueInput): Pence {
  const n = compoundingPerYear;
  const periods = n * years;
  if (annualRate === 0) {
    return roundPence(new Decimal(principal).plus(new Decimal(pmt).times(periods)));
  }
  const i = new Decimal(annualRate).div(n);
  const growth = i.plus(1).pow(periods);
  let annuity = new Decimal(pmt).times(growth.minus(1).div(i));
  if (timing === 'start') annuity = annuity.times(i.plus(1));
  return roundPence(new Decimal(principal).times(growth).plus(annuity));
}

/** Deflate a nominal pence amount to today's money. real = nominal/(1+infl)^years */
export function realValue(nominal: Pence, inflationPct: number, years: number): Pence {
  const factor = new Decimal(1).plus(inflationPct / 100).pow(years);
  return roundPence(new Decimal(nominal).div(factor));
}

export interface ProjectionPoint {
  month: number; // 0-based month index (0 = start)
  balance: Pence;
  contributed: Pence; // principal + Σ contributions to date
  growth: Pence; // balance − contributed
}

export interface SeriesInput {
  principal: Pence;
  monthlyContribution: Pence;
  annualRatePct: number;
  months: number;
  timing?: ContributionTiming;
  /** Step the rate on a known date, e.g. a boosted saver reverting (§5.5). */
  rateStep?: { afterMonth: number; newAnnualRatePct: number };
}

/** Month-by-month simulation (monthly compounding, monthlyRate = annual/12). */
export function projectSeries({
  principal,
  monthlyContribution,
  annualRatePct,
  months,
  timing = 'end',
  rateStep,
}: SeriesInput): ProjectionPoint[] {
  const points: ProjectionPoint[] = [];
  let balance = new Decimal(principal);
  let contributed = new Decimal(principal);

  points.push({ month: 0, balance: principal, contributed: principal, growth: 0 });

  for (let m = 1; m <= months; m++) {
    const activeRatePct =
      rateStep && m > rateStep.afterMonth ? rateStep.newAnnualRatePct : annualRatePct;
    const monthlyRate = new Decimal(activeRatePct).div(100).div(12);

    if (timing === 'start') {
      balance = balance.plus(monthlyContribution);
      contributed = contributed.plus(monthlyContribution);
      balance = balance.times(monthlyRate.plus(1));
    } else {
      balance = balance.times(monthlyRate.plus(1));
      balance = balance.plus(monthlyContribution);
      contributed = contributed.plus(monthlyContribution);
    }
    const bal = roundPence(balance);
    const contrib = roundPence(contributed);
    points.push({ month: m, balance: bal, contributed: contrib, growth: bal - contrib });
  }
  return points;
}

/**
 * Month at which cumulative growth first exceeds total contributed — the
 * motivating "your money now earns more than you pay in" crossover (§4.4).
 */
export function crossoverMonth(points: ProjectionPoint[]): number | null {
  for (const p of points) {
    if (p.month > 0 && p.growth > p.contributed) return p.month;
  }
  return null;
}

export interface Scenario {
  key: 'pessimistic' | 'expected' | 'optimistic';
  ratePct: number;
}

export interface ScenarioProjection {
  scenario: Scenario;
  points: ProjectionPoint[];
  finalNominal: Pence;
  finalReal: Pence;
  crossover: number | null;
}

/** Run three scenarios together for the shaded-band chart (§4.4). */
export function projectScenarios(
  base: Omit<SeriesInput, 'annualRatePct'>,
  scenarios: Scenario[],
  inflationPct: number,
): ScenarioProjection[] {
  const years = base.months / 12;
  return scenarios.map((scenario) => {
    const points = projectSeries({ ...base, annualRatePct: scenario.ratePct });
    const finalNominal = points[points.length - 1]?.balance ?? base.principal;
    return {
      scenario,
      points,
      finalNominal,
      finalReal: realValue(finalNominal, inflationPct, years),
      crossover: crossoverMonth(points),
    };
  });
}

/** Standard horizon presets in months (§4.4 / §5.5). */
export function horizonPresets(params: {
  currentAge: number;
  fireAge: number;
  pensionAccessAge: number;
}): { label: string; months: number }[] {
  const yearsTo = (age: number) => Math.max(0, Math.round((age - params.currentAge) * 12));
  return [
    { label: '3m', months: 3 },
    { label: '6m', months: 6 },
    { label: '9m', months: 9 },
    { label: '1y', months: 12 },
    { label: '2y', months: 24 },
    { label: '5y', months: 60 },
    { label: '10y', months: 120 },
    { label: '20y', months: 240 },
    { label: `FIRE (${params.fireAge})`, months: yearsTo(params.fireAge) },
    { label: `Pension (${params.pensionAccessAge})`, months: yearsTo(params.pensionAccessAge) },
  ];
}
