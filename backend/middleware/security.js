import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { badRequest, forbidden } from '../utils/AppError.js';

const hasUnsafeKey = (value) => {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasUnsafeKey);
  return Object.entries(value).some(
    ([key, v]) => key.includes('$') || key.includes('.') || key === '__proto__' || hasUnsafeKey(v),
  );
};

/** Rejects MongoDB operators in user input. Zod then restricts every field to a plain type. */
export function rejectMongoOperators(req, res, next) {
  if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query)) {
    throw badRequest('Request contains characters that are not allowed in field names');
  }
  next();
}

/** CSRF defence on top of the SameSite cookie: browsers always send Origin on cross-site writes. */
export function checkOrigin(req, res, next) {
  const { origin } = req.headers;
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (isWrite && origin && !env.clientOrigins.includes(origin)) {
    throw forbidden('Requests from this origin are not allowed');
  }
  next();
}

const limiter = (options) =>
  rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest && process.env.TEST_RATE_LIMIT !== 'on',
    message: { message: 'Too many attempts. Wait a few minutes and try again.' },
    ...options,
  });

// Only failed logins count, so a shared campus IP is not locked out by normal use.
export const loginLimiter = limiter({ windowMs: 15 * 60e3, limit: 20, skipSuccessfulRequests: true });
// Every request here may send an email, so all of them count.
export const forgotLimiter = limiter({ windowMs: 15 * 60e3, limit: 30 });
export const registerLimiter = limiter({ windowMs: 60 * 60e3, limit: 60 });
export const apiLimiter = limiter({ windowMs: 60e3, limit: 600 });
