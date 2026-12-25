import bcrypt from 'bcrypt';
import { College, User } from '../models/index.js';
import { ROLES } from '../config/constants.js';
import { env } from '../config/env.js';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/AppError.js';
import { collegeDomain, collegeForEmail, registrationDomains } from './collegeService.js';
import { getAllowedEmailDomains } from './settingsService.js';

const ROUNDS = env.isTest ? 4 : 12;
export const hashPassword = (plain) => bcrypt.hash(plain, ROUNDS);

// Compared against when the email is unknown, so response time does not reveal valid accounts.
const placeholderHash = hashPassword('no-such-account');

export async function publicUser(user) {
  const college = await College.findById(user.collegeId).lean();
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isPlatformAdmin: Boolean(user.isPlatformAdmin),
    college: { id: String(user.collegeId), name: college?.name ?? '', isDemo: Boolean(college?.isDemo) },
    department: user.department ?? null,
    graduationYear: user.graduationYear ?? null,
    photoAt: user.photoAt ?? null,
    createdAt: user.createdAt,
  };
}

export async function register({ name, email, password, collegeName, department, graduationYear }) {
  const domains = await getAllowedEmailDomains();
  if (!domains.length) throw forbidden('Registration is closed. Contact the placement cell.');
  const accepted = registrationDomains(domains);
  if (!collegeDomain(email.split('@')[1], accepted)) {
    throw badRequest(`Use your college email address, ending in ${domains.join(', ')}`, [
      { field: 'email', message: 'This is not a recognised college address' },
    ]);
  }
  if (await User.exists({ email })) throw conflict('An account with this email already exists');
  const college = await collegeForEmail(email, accepted, collegeName);
  // The role is always student here, whatever the client sends.
  return User.create({
    name, email, department, graduationYear,
    collegeId: college._id,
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
