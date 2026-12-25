import { College, User } from '../models/index.js';
import { hashPassword } from '../services/authService.js';
import { ensureOfficialCollege } from '../services/collegeService.js';
import { email, password } from '../validators/authValidators.js';

const DEFAULT_COLLEGE = 'iitism.ac.in';

/**
 * Creates the first platform admin from ADMIN_* variables. An existing account is never changed.
 * They start on the college their address belongs to, or on the first one with official reports.
 */
export async function ensureAdmin() {
  const parsedEmail = email.safeParse(process.env.ADMIN_EMAIL || '');
  const parsedPassword = password.safeParse(process.env.ADMIN_PASSWORD || '');
  if (!parsedEmail.success) throw new Error('Set ADMIN_EMAIL to a valid email address');
  if (!parsedPassword.success || parsedPassword.data.length < 12) {
    throw new Error('Set ADMIN_PASSWORD to at least 12 characters with a letter and a number');
  }
  const existing = await User.findOne({ email: parsedEmail.data });
  if (existing) return { user: existing, created: false };
  const college = (await ensureOfficialCollege(parsedEmail.data.split('@')[1]))
    ?? (await College.findOne({ isDemo: false }).sort({ createdAt: 1 }))
    ?? (await ensureOfficialCollege(DEFAULT_COLLEGE));
  const user = await User.create({
    name: process.env.ADMIN_NAME || 'Placement Admin',
    email: parsedEmail.data,
    password: await hashPassword(parsedPassword.data),
    role: 'admin',
    isPlatformAdmin: true,
    collegeId: college._id,
  });
  return { user, college, created: true };
}
