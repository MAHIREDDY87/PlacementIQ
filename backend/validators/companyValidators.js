import { z } from 'zod';
import { COMPANY_TYPES, DRIVE_TYPES, JOB_TYPES, RECORD_VERIFICATION, RECRUITMENT_STATUSES, ROUND_KINDS, SOURCE_TYPES } from '../config/constants.js';
import { normalize } from '../utils/text.js';
import {
  count, date, department, listQuery, money, nullableDate, objectId, requiredText, season, stringList,
  text, updateOf, url,
} from './common.js';

const share = z.number('Enter a number').min(0).max(100, 'This is a percentage').nullable();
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
  jobType: z.enum(JOB_TYPES).optional(),
  vacancies: count.nullable().optional(),
  fixedPay: money.nullable().optional(),
  stipend: z.number('Enter a number').min(0, 'Cannot be negative').max(10_000_000).nullable().optional(),
  bond: text(500).optional(),
  minimumTenth: share.optional(),
  minimumTwelfth: share.optional(),
  graduationYears: z.array(z.number().int().min(2000).max(2100)).max(10).optional(),
  acceptsApplications: z.boolean().optional(),
  // Rounds and questions keep their _id when edited, so applications stay linked to them.
  rounds: z.array(z.object({
    _id: objectId.optional(), name: requiredText('Round name', 100), kind: z.enum(ROUND_KINDS).optional(), startsAt: nullableDate.optional(),
    venue: text(200).optional(), link: url.optional(), instructions: text(2000).optional(),
  })).max(15).optional(),
  questions: z.array(z.object({ _id: objectId.optional(), text: requiredText('Question', 300), required: z.boolean().optional() })).max(15).optional(),
  attachments: z.array(z.object({ label: requiredText('Name', 100), url: url.refine(Boolean, 'Enter a link') })).max(10).optional(),
};

const sourceShape = {
  sourceType: z.enum(SOURCE_TYPES).optional(),
  sourceName: text(200).optional(),
  sourceUrl: url.optional(),
  verification: z.enum(RECORD_VERIFICATION).optional(),
};
const companyShape = {
  ...sourceShape,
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
  ...sourceShape,
  rows: z
    .array(
      z.object({
        line: z.number().int().min(1),
        company: text(120), companyType: text(50).default(''), visitDate: text(20).default(''), status: text(50).default(''),
        location: text(200).default(''), jobTitle: text(150).default(''), role: text(100).default(''), package: text(20).default(''),
        branches: text(1000).default(''), cgpa: text(20).default(''), tenth: text(20).default(''), twelfth: text(20).default(''), backlogs: text(20).default(''),
        deadline: text(20).default(''), jobType: text(50).default(''), skills: text(1000).default(''), description: text(5000).default(''),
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
