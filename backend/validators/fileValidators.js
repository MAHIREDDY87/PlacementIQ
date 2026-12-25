import { z } from 'zod';
import { EDUCATION_LEVELS, EDUCATION_TYPES, SCORE_TYPES, STUDENT_FILE_KINDS } from '../config/constants.js';
import { count, objectId, requiredText, text } from './common.js';

export const uploadQuery = z.object({ kind: z.enum(Object.keys(STUDENT_FILE_KINDS)), title: text(120).optional(), fileName: requiredText('File name', 255), semester: z.coerce.number().int().min(1).max(10).optional(), educationId: objectId.optional() })
  .refine((v) => (v.kind === 'education') === Boolean(v.educationId), { message: 'Choose the education this marksheet belongs to', path: ['educationId'] })
  .refine((v) => !v.semester || v.kind === 'btech', { message: 'Only B.Tech grade sheets belong to a semester', path: ['semester'] });

const phone = z.union([z.literal(''), z.string().trim().regex(/^\+?[\d\s-]{7,18}$/, 'Enter a phone number')]).optional();
const marks = (max) => z.number('Enter a number').min(0, 'Cannot be negative').max(max, `Cannot be more than ${max}`).nullable().optional();
export const marksBody = z.object({
  cgpa: marks(10), activeBacklogs: count.max(100).nullable().optional(), tenthPercent: marks(100), twelfthPercent: marks(100),
  phone,
});
const points = z.number('Enter a number').min(0, 'Cannot be negative').max(10, 'Cannot be more than 10').nullable();
const backlogs = count.max(100).nullable().default(null);
export const courseBody = z.object({
  currentSemester: z.number().int().min(1).max(11),
  semesters: z.array(z.object({ sgpa: points, cgpa: points, ongoingBacklogs: backlogs, totalBacklogs: backlogs })).max(10),
  program: text(60).optional(), branch: text(100).optional(), rollNumber: text(30).optional(), phone,
  startYear: z.number().int().min(2000).max(2100).nullable().optional(),
}).refine((v) => v.semesters.length === v.currentSemester - 1, { message: 'Fill in every semester before your current one', path: ['semesters'] });
const year = z.number('Enter a year').int().min(1970, 'Enter a valid year').max(2100, 'Enter a valid year');
const inOrder = [(v) => v.endYear >= v.startYear, { message: 'The last year cannot be before the first', path: ['endYear'] }];
const score = z.number('Enter a number').min(0, 'Cannot be negative').max(100000).nullable().default(null);
// Class 10 and class 12 are filled in from the marksheet, so they may be saved before everything is known.
const isPartial = (v) => v.level !== 'other';
export const educationBody = z.object({
  _id: objectId.optional(), level: z.enum(EDUCATION_LEVELS), title: text(80).default(''),
  institution: text(150).default(''), board: text(150).default(''), program: text(60).default(''), branch: text(100).default(''),
  educationType: z.enum(EDUCATION_TYPES), startYear: year.nullable(), endYear: year.nullable(),
  scoreType: z.enum(SCORE_TYPES), obtained: score, total: score, percentage: z.number('Enter a number').min(0, 'Cannot be negative').max(100, 'Cannot be more than 100').nullable().default(null),
}).refine(...inOrder)
  .refine((v) => isPartial(v) || (v.institution && v.board && v.startYear && v.endYear), { message: 'Enter the institution, the board or university and both years', path: ['institution'] })
  .refine((v) => v.level !== 'other' || v.title, { message: 'Enter the name of the course', path: ['title'] })
  .refine((v) => v.scoreType === 'Percentage' || (isPartial(v) && v.scoreType === 'Marks' && v.obtained === null && v.total === null) || (v.obtained !== null && v.total > 0 && v.obtained <= v.total), { message: 'Enter the score and the maximum. The score cannot be higher.', path: ['obtained'] })
  .refine((v) => v.scoreType === 'Marks' || v.percentage !== null, { message: 'Enter the percentage', path: ['percentage'] });
export const gapBody = z.object({ _id: objectId.optional(), startYear: year, endYear: year, reason: requiredText('Reason', 300) }).refine(...inOrder);
export const listMarksQuery = z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(), show: z.enum(['unchecked', 'hold']).optional(),
});
export const reviewMarksBody = z.object({ verified: z.boolean().optional(), hold: text(300).optional() }).refine((v) => Object.keys(v).length, 'Nothing to update');
