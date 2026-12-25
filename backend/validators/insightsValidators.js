import { z } from 'zod';
import { OFFER_STATUSES, RECORD_VERIFICATION } from '../config/constants.js';
import { date, department, objectId, season, text } from './common.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2025-11');
const slot = z.string().regex(/^(0[1-9]|1[0-2])$/, 'Use a month from 01 to 12');
const category = z.enum(['circuital', 'nonCircuital', 'both', 'circuitalOnly', 'nonCircuitalOnly']);
const inSeason = { placementYear: season };

export const seasonOnlyQuery = z.object(inSeason);
export const anySeasonQuery = z.object({ placementYear: season.optional() });
export const monthlyQuery = z.object({ ...inSeason, department: department.optional(), category: category.optional() });
export const monthDetailQuery = z.object({ ...inSeason, month });
export const compareQuery = z.object({
  first: season, second: season, department: department.optional(), month: slot.optional(),
});
export const samePeriodQuery = z.object({ from: slot, to: slot.optional(), sameDay: z.enum(['true', 'false']).default('true').transform((v) => v === 'true') });
export const progressQuery = z.object({ ...inSeason, on: date.optional() });
export const recordsQuery = z.object({
  metric: z.enum(['companies', 'openings', 'selections', 'departments', 'packages']),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  placementYear: season.optional(), month: month.optional(), department: department.optional(), category: category.optional(),
  company: z.string().trim().max(120).optional(), roleId: objectId.optional(),
  status: z.enum(['upcoming', 'hiring', 'completed']).optional(), // "Taken" is accepted or joined.
  offerStatus: z.enum([...OFFER_STATUSES, 'Taken']).optional(), withJobs: z.enum(['yes']).optional(), verification: z.enum(RECORD_VERIFICATION).optional(), basis: z.enum(['offers']).optional(),
});
export const closeBody = z.object({ ...inSeason, month: month.optional(), reason: text(500).optional() });
export const groupingBody = z.object({ circuital: z.array(department).transform((v) => [...new Set(v)]).nullable() });
