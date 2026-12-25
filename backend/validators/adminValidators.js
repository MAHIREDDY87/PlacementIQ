import { z } from 'zod';
import { ROLES, SUBMISSION_STATUSES } from '../config/constants.js';
import { isSharedEnding } from '../utils/domains.js';
import { department, listQuery, objectId, requiredText, text, updateOf, url } from './common.js';
import { email, graduationYear, password } from './authValidators.js';

const userShape = {
  name: requiredText('Full name', 100),
  email,
  password,
  role: z.enum(Object.values(ROLES)),
  department: department.nullable().optional(),
  graduationYear: graduationYear.nullable().optional(),
};

export const createUserBody = z
  .object(userShape)
  .refine((v) => v.role !== ROLES.STUDENT || v.department, { path: ['department'], message: 'Department is required' });
export const updateUserBody = updateOf({ ...userShape, isActive: z.boolean() });
export const listUsersQuery = listQuery(['name', 'email', 'createdAt'], 'name', {
  role: z.enum(Object.values(ROLES)).optional(),
  department: department.optional(),
});

export const createSubmissionBody = z.object({
  companyName: requiredText('Company name', 120),
  roleName: text(150).optional(),
  description: text(2000).min(10, 'Add a little more detail (10 characters or more)'),
});
export const reviewSubmissionBody = z.object({
  status: z.enum(['Approved', 'Rejected']),
  reviewNote: text(1000).optional(),
});
export const listSubmissionsQuery = listQuery(['createdAt'], '-createdAt', {
  status: z.enum(SUBMISSION_STATUSES).optional(),
});

export const listAuditQuery = listQuery(['timestamp'], '-timestamp', {
  entityType: z.enum(['Company', 'Role', 'CompanyRole', 'PlacementSeason', 'PlacementResult', 'StudentOffer', 'User', 'Submission', 'Setting', 'College', 'Application', 'AcademicRecord', 'CareerCard', 'MonthlySnapshot']).optional(),
});

const domain = (message) => z.string().trim().toLowerCase().regex(/^([a-z\d-]+\.)*[a-z]{2,}$/, message);
export const settingsBody = z.object({ allowedEmailDomains: z.array(domain('Enter endings like ac.in or college.edu')).max(20) });

const collegeShape = {
  name: requiredText('College name', 150),
  // At least one dot, so a shared ending such as "edu" cannot be claimed by one college.
  emailDomains: z.array(domain('Enter a domain like college.ac.in').refine((v) => v.includes('.') && !isSharedEnding(v), 'Enter the college\'s own domain, like college.ac.in')).min(1, 'Add an email domain').max(10),
  website: url.optional(),
};
export const createCollegeBody = z.object(collegeShape);
export const updateCollegeBody = updateOf(collegeShape);
export const openCollegeBody = z.object({ collegeId: objectId });
