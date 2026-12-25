import { z } from 'zod';
import { COMPANY_TYPES, DRIVE_TYPES, RECRUITMENT_STATUSES } from '../config/constants.js';
import { normalize } from '../utils/text.js';
import {
  count, date, department, listQuery, money, nullableDate, objectId, requiredText, season, stringList,
  text, updateOf, url,
} from './common.js';

const associationShape = {
  roleId: objectId,
  originalJobTitle: requiredText('Job title', 150).refine((v) => normalize(v), 'Job title is required'),
  description: text(5000).optional(),
  eligibleBranches: z.array(department).transform((v) => [...new Set(v)]).optional(),
  minimumCGPA: z.number().min(0).max(10, 'CGPA is out of 10').nullable().optional(),
  activeBacklogsAllowed: count.optional(),
  package: money.nullable().optional(),
  jobLocation: text(200).optional(),
  applicationDeadline: nullableDate.optional(),
  requiredSkills: stringList.optional(),
};

const companyShape = {
  name: requiredText('Company name', 120).refine((v) => normalize(v), 'Company name is required'),
  website: url.optional(),
  logo: url.optional(),
  description: text(5000).optional(),
  companyType: z.enum(COMPANY_TYPES, 'Choose a company type'),
  visitDate: date,
  placementYear: season,
  driveType: z.enum(DRIVE_TYPES).optional(),
  location: text(200).optional(),
  recruitmentStatus: z.enum(RECRUITMENT_STATUSES).optional(),
  notes: text(5000).optional(),
};

export const createCompanyBody = z.object({
  ...companyShape,
  roles: z.array(z.object(associationShape)).max(50).optional(),
});
export const updateCompanyBody = updateOf(companyShape);

export const importCompaniesBody = z.object({
  placementYear: season,
  rows: z
    .array(
      z.object({
        line: z.number().int().min(1),
        company: text(120), companyType: text(50).default(''), visitDate: text(20).default(''), status: text(50).default(''),
        location: text(200).default(''), jobTitle: text(150).default(''), role: text(100).default(''), package: text(20).default(''),
      }),
    )
    .min(1, 'The sheet has no rows')
    .max(300, 'Import up to 300 rows at a time'),
});

export const listCompaniesQuery = listQuery(['name', 'visitDate', 'createdAt', 'updatedAt'], '-visitDate', {
  placementYear: season.optional(),
  companyType: z.enum(COMPANY_TYPES).optional(),
  recruitmentStatus: z.enum(RECRUITMENT_STATUSES).optional(),
  roleId: objectId.optional(),
});

export const createCompanyRoleBody = z.object({ companyId: objectId, ...associationShape });
export const updateCompanyRoleBody = updateOf(associationShape);
export const listCompanyRolesQuery = listQuery(['createdAt', 'package', 'applicationDeadline'], '-createdAt', {
  companyId: objectId.optional(),
  roleId: objectId.optional(),
});

export const updateStatusBody = z
  .object({
    recruitmentStatus: z.enum(RECRUITMENT_STATUSES),
    registeredCount: count.nullable(),
    participatedCount: count.nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
