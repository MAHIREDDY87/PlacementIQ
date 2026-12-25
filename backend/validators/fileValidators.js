import { z } from 'zod';
import { STUDENT_FILE_KINDS } from '../config/constants.js';
import { count, requiredText, text } from './common.js';

export const uploadQuery = z.object({ kind: z.enum(Object.keys(STUDENT_FILE_KINDS)), title: text(120).optional(), fileName: requiredText('File name', 255) });

const marks = (max) => z.number('Enter a number').min(0, 'Cannot be negative').max(max, `Cannot be more than ${max}`).nullable().optional();
export const marksBody = z.object({
  cgpa: marks(10), activeBacklogs: count.max(100).nullable().optional(), tenthPercent: marks(100), twelfthPercent: marks(100),
  phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[\d\s-]{7,18}$/, 'Enter a phone number')]).optional(),
});
const points = z.number('Enter a number').min(0, 'Cannot be negative').max(10, 'Cannot be more than 10');
export const semestersBody = z.object({
  currentSemester: z.number().int().min(1).max(10),
  semesters: z.array(z.object({ sgpa: points, cgpa: points })).max(9),
}).refine((v) => v.semesters.length === v.currentSemester - 1, { message: 'Fill in every semester before your current one', path: ['semesters'] });
export const listMarksQuery = z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(), show: z.enum(['unchecked', 'hold']).optional(),
});
export const reviewMarksBody = z.object({ verified: z.boolean().optional(), hold: text(300).optional() }).refine((v) => Object.keys(v).length, 'Nothing to update');
