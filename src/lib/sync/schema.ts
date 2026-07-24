import { z } from 'zod';

/**
 * Zod schemas for validating imported JSON (§2). We validate the envelope and
 * key fields strictly (so we can trust conflict metadata and money integers)
 * while allowing entities to carry extra/forward-compatible fields.
 */

const pence = z.number().int();
const iso = z.string();
const base = {
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
};

const settingsSchema = z
  .object({
    ...base,
    grossAnnualSalary: pence,
    payday: z.number().int().min(1).max(31),
    displayMode: z.enum(['visual', 'numbers']),
    theme: z.enum(['dark', 'light']),
  })
  .passthrough();

const accountSchema = z
  .object({
    ...base,
    name: z.string(),
    type: z.string(),
    openingBalance: pence,
  })
  .passthrough();

const transactionSchema = z
  .object({
    ...base,
    date: iso,
    amount: pence,
    type: z.enum(['Spend', 'Income', 'Transfer', 'InterestEarned', 'Fee', 'Refund', 'Adjustment']),
    bucket: z.enum(['Mandatory', 'Savings', 'Free']),
  })
  .passthrough();

const looseEntity = z.object(base).passthrough();

export const portableDataSchema = z
  .object({
    schemaVersion: z.number().int(),
    lastModifiedISO: z.string(),
    revision: z.number().int().min(0),
    deviceId: z.string(),
    settings: settingsSchema,
    accounts: z.array(accountSchema),
    pots: z.array(looseEntity),
    transactions: z.array(transactionSchema),
    recurringTemplates: z.array(looseEntity),
    monthlySnapshots: z.array(looseEntity),
    pensionRecords: z.array(looseEntity),
    properties: z.array(looseEntity),
    mortgages: z.array(looseEntity),
    goals: z.array(looseEntity),
    valuations: z.array(looseEntity).default([]),
    reminders: z.array(looseEntity).default([]),
    eventMarkers: z.array(looseEntity).default([]),
  })
  .passthrough();

export type ParsedPortableData = z.infer<typeof portableDataSchema>;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validatePortableData(raw: unknown): ValidationResult {
  const result = portableDataSchema.safeParse(raw);
  if (result.success) return { ok: true, errors: [] };
  return {
    ok: false,
    errors: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
  };
}
