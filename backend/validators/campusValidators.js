import { z } from 'zod';
import { DIFFICULTIES, JOB_TYPES, SUBMISSION_STATUSES } from '../config/constants.js';
import { email } from './authValidators.js';
import { department, objectId, requiredText, season, text } from './common.js';

const page = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const search = z.string().trim().max(100).optional();
const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

export const listOpeningsQuery = z.object({
  ...page, search, placementYear: season.optional(), department: department.optional(), jobType: z.enum(JOB_TYPES).optional(),
  show: z.enum(['open', 'eligible', 'saved']).optional(), sort: z.enum(['newest', 'deadline', 'package', 'company']).default('newest'),
});
export const forYouQuery = z.object({ placementYear: season.optional(), department: z.union([z.literal('all'), department]).optional() });
export const applyBody = z.object({ resumeId: objectId.nullable().optional(), answers: z.array(z.object({ questionId: objectId, answer: text(2000) })).max(15).optional() });
export const saveBody = z.object({ saved: z.boolean() });
export const addApplicantBody = z.object({ email });
export const applicantsBody = z
  .object({
    applicationIds: z.array(objectId).min(1, 'Choose at least one student').max(500),
    action: z.enum(['move', 'attendance', 'stop', 'withdraw', 'select']),
    roundId: objectId.optional(),
    attendance: z.enum(['Present', 'Absent']).nullable().optional(),
    package: z.number().min(0).max(1000).nullable().optional(),
  })
  .refine((v) => !['move', 'attendance'].includes(v.action) || v.roundId, { path: ['roundId'], message: 'Choose a round' });

const bulletin = {
  title: requiredText('Title', 150), body: requiredText('Message', 5000), departments: z.array(department).optional(),
  graduationYears: z.array(z.number().int().min(2000).max(2100)).max(10).optional(), openingId: objectId.nullable().optional(), pinned: z.boolean().optional(),
  choices: z.array(requiredText('Answer', 100)).max(8).refine((v) => v.length !== 1, 'Add at least two answers').optional(),
};
export const createBulletinBody = z.object(bulletin);
export const updateBulletinBody = z.object(bulletin).partial().refine((v) => Object.keys(v).length, 'Nothing to update');
export const pageQuery = z.object(page);
export const answerBody = z.object({ choice: z.number().int().min(0) });

export const listDiariesQuery = z.object({ ...page, search, status: z.enum(SUBMISSION_STATUSES).optional(), mine: flag });
export const createDiaryBody = z.object({
  companyName: requiredText('Company name', 120), jobTitle: text(150).optional(), placementYear: season, difficulty: z.enum(DIFFICULTIES),
  rounds: text(5000).min(30, 'Describe the rounds in a little more detail (30 characters or more)'), tips: text(3000).optional(), anonymous: z.boolean().optional(),
});
export const reviewDiaryBody = z.object({ status: z.enum(['Approved', 'Rejected']) });
