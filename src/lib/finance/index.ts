/**
 * The pure, dependency-free (except decimal.js / date-fns) calculation engine.
 * Every function is unit-tested — the numbers here are meant to be trustworthy
 * without re-checking (§4). UI code imports only from this barrel.
 */
export * from './money';
export * from './constants';
export * from './dates';
export * from './tax';
export * from './payslip';
export * from './investmentGrowth';
export * from './projections';
export * from './savings';
export * from './mortgage';
export * from './property';
export * from './safeToSpend';
export * from './netWorth';
export * from './savingsRate';
export * from './fire';
export * from './sinkingFund';
