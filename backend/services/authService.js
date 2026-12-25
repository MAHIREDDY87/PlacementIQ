import bcrypt from 'bcrypt';
import { User } from '../models/index.js';
import { ROLES } from '../config/constants.js';
import { env } from '../config/env.js';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/AppError.js';
import { getAllowedEmailDomains } from './settingsService.js';

const ROUNDS = env.isTest ? 4 : 12;
export const hashPassword = (plain) => bcrypt.hash(plain, ROUNDS);

// Compared against when the email is unknown, so response time does not reveal valid accounts.
const placeholderHash = hashPassword('no-such-account');

export const publicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  collegeName: user.collegeName ?? '',
  department: user.department ?? null,
  graduationYear: user.graduationYear ?? null,
  createdAt: user.createdAt,
});

/** "ac.in" allows every address below it, such as iitx.ac.in. "college.edu" allows that college only. */
const domainAllowed = (domain, allowed) => allowed.some((entry) => domain === entry || domain.endsWith(`.${entry}`));

export async function register({ name, email, password, collegeName, department, graduationYear }) {
  const domains = await getAllowedEmailDomains();
  if (!domains.length) throw forbidden('Registration is closed. Contact the placement cell.');
  if (!domainAllowed(email.split('@')[1], domains)) {
    throw badRequest(`Use your college email address, ending in ${domains.join(', ')}`, [
      { field: 'email', message: 'This is not a recognised college address' },
    ]);
  }
  if (await User.exists({ email })) throw conflict('An account with this email already exists');
  // The role is always student here, whatever the client sends.
  return User.create({
    name, email, collegeName, department, graduationYear,
    role: ROLES.STUDENT,
    password: await hashPassword(password),
  });
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password +tokenVersion');
  const matches = await bcrypt.compare(password, user?.password ?? (await placeholderHash));
  if (!user || !matches) throw unauthorized('Email or password is incorrect');
  if (!user.isActive) throw forbidden('This account is deactivated. Contact the placement cell.');
  return user;
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+password +tokenVersion');
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw badRequest('Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }
  user.password = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();
  return user;
}
