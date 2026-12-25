import { z } from 'zod';
import { OFFER_STATUSES, RESULT_STATUSES, VERIFICATION_STATUSES } from '../config/constants.js';
import {
  count, date, department, listQuery, money, nullableDate, objectId, season, text, updateOf,
} from './common.js';

const roleResult = z.object({
  roleId: objectId,
  selectedCount: count,
  package: money.nullable().optional(),
  highestPackage: money.nullable().optional(),
  averagePackage: money.nullable().optional(),
});

const resultShape = {
  totalRegistered: count.nullable().optional(),
  totalParticipated: count.nullable().optional(),
  totalSelected: count.nullable().optional(),
  roleResults: z.array(roleResult).max(50).optional(),
  departmentResults: z.array(z.object({ department, selectedCount: count })).max(60)
    .refine((v) => new Set(v.map((d) => d.department)).size === v.length, 'List each department once').optional(),
  highestPackage: money.nullable().optional(),
  averagePackage: money.nullable().optional(),
  recruitmentCompletedAt: nullableDate.optional(),
};

export const createResultBody = z.object({ companyId: objectId, ...resultShape });
export const updateResultBody = updateOf({ ...resultShape, correctionReason: text(500).optional() });
export const unpublishBody = z.object({ reason: text(500).min(5, 'Give a short reason') });
export const listResultsQuery = listQuery(['resultsPublishedAt', 'totalSelected', 'updatedAt'], '-resultsPublishedAt', {
  placementYear: season.optional(),
  status: z.enum(RESULT_STATUSES).optional(),
});

const offerShape = {
  roleId: objectId,
  offerStatus: z.enum(OFFER_STATUSES).optional(),
  package: money,
  selectionDate: date,
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
};
export const createOfferBody = z.object({ studentId: objectId, companyId: objectId, ...offerShape });
export const replyOfferBody = z.object({ offerStatus: z.enum(['Accepted', 'Declined'], 'Choose to accept or decline') });
export const updateOfferBody = updateOf(offerShape);
export const listOffersQuery = listQuery(['selectionDate', 'package', 'createdAt'], '-selectionDate', {
  placementYear: season.optional(),
  companyId: objectId.optional(),
  studentId: objectId.optional(),
  offerStatus: z.enum(OFFER_STATUSES).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
});

const limit = (max) => z.number().int().min(1).max(max).nullable().optional();
const seasonShape = {
  offerRules: z.object({ maxOffers: limit(20), upliftPercent: z.number().min(0).max(1000).nullable().optional(), maxActiveApplications: limit(500), note: text(2000).optional() }).optional(),
  name: season.refine((v) => (Number(v.slice(0, 4)) + 1) % 100 === Number(v.slice(5)), 'Years must be consecutive, like 2025-26'),
  startDate: date,
  endDate: date,
  isActive: z.boolean().optional(),
  eligibleStudents: z
    .array(z.object({ department, count }))
    .refine((v) => new Set(v.map((e) => e.department)).size === v.length, 'List each department once')
    .optional(),
};
export const createSeasonBody = z.object(seasonShape);
export const updateSeasonBody = updateOf(seasonShape);
