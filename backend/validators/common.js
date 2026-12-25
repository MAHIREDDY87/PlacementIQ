import { z } from 'zod';
import { DEPARTMENTS, SEASON_PATTERN } from '../config/constants.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const season = z.string().regex(SEASON_PATTERN, 'Season must look like 2025-26');
export const department = z.enum(DEPARTMENTS, 'Choose a department from the list');
export const text = (max) => z.string().trim().max(max, `Must be ${max} characters or fewer`);
export const requiredText = (label, max) => text(max).min(1, `${label} is required`);
export const url = z.union([
  z.literal(''),
  z.url({ protocol: /^https?$/, error: 'Enter a full URL starting with http:// or https://' }),
]);
export const date = z.coerce.date('Enter a valid date');
export const nullableDate = z.union([z.null(), z.literal('').transform(() => null), date]);
export const count = z.number('Enter a number').int('Must be a whole number').min(0, 'Cannot be negative');
export const money = z.number('Enter a number').min(0, 'Cannot be negative').max(1000, 'Packages are in LPA');
export const stringList = z.array(text(100).min(1)).max(50);

export const idParams = z.object({ id: objectId });
export const companyIdParams = z.object({ companyId: objectId });

export const listQuery = (sortFields, defaultSort, extra = {}) =>
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    sort: z.enum(sortFields.flatMap((f) => [f, `-${f}`])).default(defaultSort),
    ...extra,
  });

export const seasonQuery = z.object({ placementYear: season.optional() });

/** Update payloads: every field optional, but at least one must be present. */
export const updateOf = (shape) =>
  z
    .object(shape)
    .partial()
    .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
