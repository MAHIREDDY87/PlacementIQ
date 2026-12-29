import { z } from 'zod';
import { department, requiredText } from './common.js';

export const email = z.email('Enter a valid email address').max(254).transform((v) => v.toLowerCase());

// bcrypt only reads the first 72 bytes, so longer passwords are refused rather than truncated.
export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use at most 72 characters')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Include at least one letter and one number');

export const graduationYear = z
  .number('Enter a year')
  .int()
  .min(2000, 'Enter a valid year')
  .max(2100, 'Enter a valid year');

export const registerBody = z
  .object({
    name: requiredText('Full name', 100),
    email,
    password,
    confirmPassword: z.string(),
    collegeName: requiredText('College name', 150),
    department,
    graduationYear,
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const loginBody = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(200),
});

export const forgotBody = z.object({ email });
export const resetBody = z.object({
  email,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from the email'),
  newPassword: password,
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(200),
  newPassword: password,
});
