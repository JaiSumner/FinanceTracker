import { describe, expect, it } from 'vitest';
import { toPence, toPounds } from './money';
import {
  computeEmployeeNI,
  computeEmployerNI,
  computeIncomeTax,
  computePersonalAllowance,
} from './tax';

describe('personal allowance taper (§4.1)', () => {
  it('is full below £100k', () => {
    expect(computePersonalAllowance(toPence(90000))).toBe(toPence(12570));
  });
  it('reduces £1 per £2 above £100k', () => {
    // £110k → reduction £5,000 → PA £7,570.
    expect(computePersonalAllowance(toPence(110000))).toBe(toPence(7570));
  });
  it('reaches zero at £125,140', () => {
    expect(computePersonalAllowance(toPence(125140))).toBe(0);
    expect(computePersonalAllowance(toPence(130000))).toBe(0);
  });
});

describe('income tax bands (§4.1)', () => {
  it('taxes a £41,200 salary at 20% above the PA', () => {
    const r = computeIncomeTax(toPence(41200));
    expect(r.personalAllowance).toBe(toPence(12570));
    expect(r.taxableIncome).toBe(toPence(41200 - 12570));
    expect(toPounds(r.total)).toBeCloseTo((41200 - 12570) * 0.2, 2);
  });
  it('applies 40% in the higher band', () => {
    const r = computeIncomeTax(toPence(60000));
    // 20% on first £37,700 + 40% on the rest of taxable income.
    const basic = 37700 * 0.2;
    const higher = (60000 - 12570 - 37700) * 0.4;
    expect(toPounds(r.total)).toBeCloseTo(basic + higher, 2);
  });
  it('applies 45% above £125,140 with zero PA (taper shifts the band)', () => {
    const r = computeIncomeTax(toPence(150000));
    expect(r.personalAllowance).toBe(0);
    // With PA fully tapered, taxable = £150,000. Basic band £37,700 @ 20%,
    // higher band up to £125,140 taxable @ 40%, additional above @ 45%.
    const basic = 37700 * 0.2; // 7,540
    const higher = (125140 - 37700) * 0.4; // 34,976
    const additional = (150000 - 125140) * 0.45; // 11,187
    expect(toPounds(r.total)).toBeCloseTo(basic + higher + additional, 0); // £53,703
  });

  it('produces a 60% effective marginal rate between £100k and £125,140', () => {
    const at100k = computeIncomeTax(toPence(100000));
    const at102k = computeIncomeTax(toPence(102000));
    const extraTax = toPounds(at102k.total - at100k.total);
    // £2,000 more income costs £1,200 more tax → 60%.
    expect(extraTax).toBeCloseTo(1200, 0);
  });
  it('supports Scottish bands', () => {
    const r = computeIncomeTax(toPence(41200), { region: 'Scotland' });
    // Scotland has more bands; tax should differ from rUK for the same salary.
    const rUK = computeIncomeTax(toPence(41200));
    expect(r.total).not.toBe(rUK.total);
  });
});

describe('National Insurance (§4.1)', () => {
  it('employee NI: 8% between PT and UEL', () => {
    const ni = computeEmployeeNI(toPence(41200));
    expect(toPounds(ni)).toBeCloseTo((41200 - 12570) * 0.08, 2);
  });
  it('employee NI: 2% above the UEL', () => {
    const ni = computeEmployeeNI(toPence(60000));
    const main = (50270 - 12570) * 0.08;
    const upper = (60000 - 50270) * 0.02;
    expect(toPounds(ni)).toBeCloseTo(main + upper, 2);
  });
  it('is zero below the primary threshold', () => {
    expect(computeEmployeeNI(toPence(10000))).toBe(0);
  });
  it('employer NI: 15% above £5,000', () => {
    const ni = computeEmployerNI(toPence(41200));
    expect(toPounds(ni)).toBeCloseTo((41200 - 5000) * 0.15, 2);
  });
});
