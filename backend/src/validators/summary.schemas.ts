import { z } from 'zod';

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const dailySummaryQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .optional(),
  tz: z
    .string()
    .trim()
    .max(64)
    .refine((val) => isValidTimeZone(val), 'Invalid IANA timezone')
    .optional()
    .default('UTC')
});

export const weeklySummaryQuerySchema = z.object({
  tz: z
    .string()
    .trim()
    .max(64)
    .refine((val) => isValidTimeZone(val), 'Invalid IANA timezone')
    .optional()
    .default('UTC')
});
