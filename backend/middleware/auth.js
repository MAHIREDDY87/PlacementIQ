import { User } from '../models/index.js';
import { runInCollege } from '../config/tenant.js';
import { ROLES } from '../config/constants.js';
import { SESSION_COOKIE, readSessionToken } from '../services/sessionService.js';
import { forbidden, unauthorized } from '../utils/AppError.js';

/**
 * Loads the user on every request so deactivation and role changes apply immediately. The rest of
 * the request then only sees records of that user's college.
 */
export async function authenticate(req, res, next) {
  const payload = readSessionToken(req.cookies?.[SESSION_COOKIE]);
  if (!payload) throw unauthorized();
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive || user.tokenVersion !== payload.v) {
    throw unauthorized('Your session has ended. Sign in again.');
  }
  req.user = user;
  runInCollege(user.collegeId, next);
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== ROLES.ADMIN) throw forbidden('Administrator access is required');
  next();
}

export function requirePlatformAdmin(req, res, next) {
  if (!req.user?.isPlatformAdmin) throw forbidden('Only a platform administrator can do this');
  next();
}

export const isAdmin = (req) => req.user?.role === ROLES.ADMIN;
