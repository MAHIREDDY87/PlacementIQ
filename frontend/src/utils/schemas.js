import { z } from 'zod';

const toNumber = (v) => (v === '' || v === null || v === undefined || Number.isNaN(v) ? null : Number(v));

export const required = (label, max = 200) => z.string().trim().min(1, `${label} is required`).max(max, `Must be ${max} characters or fewer`);
export const optionalText = z.string().trim();
export const requiredDate = z.string().min(1, 'Choose a date');
export const optionalUrl = z.string().trim().refine((v) => !v || /^https?:\/\/\S+\.\S+/.test(v), 'Enter a full URL starting with https://');

const base = z.number('Enter a number').min(0, 'Cannot be negative');
const whole = base.int('Must be a whole number');
export const optionalCount = z.preprocess(toNumber, whole.nullable());
export const requiredCount = z.preprocess(toNumber, whole);
export const optionalMoney = z.preprocess(toNumber, base.max(1000, 'Enter the package in LPA').nullable());
export const requiredMoney = z.preprocess(toNumber, base.max(1000, 'Enter the package in LPA'));
export const optionalCgpa = z.preprocess(toNumber, base.max(10, 'CGPA is out of 10').nullable());

/** "a, b , c" in a text field, a list of strings in the API. */
export const commaList = z.string().transform((v) => [...new Set(v.split(',').map((s) => s.trim()).filter(Boolean))]);
export const joinList = (list) => (list ?? []).join(', ');

export const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Include at least one letter and one number');
export const graduationYear = z.preprocess(toNumber, z.number('Enter a year').int().min(2000, 'Enter a valid year').max(2100, 'Enter a valid year'));
