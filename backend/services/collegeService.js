import mongoose from 'mongoose';
import { withTransaction } from '../config/db.js';
import { runInCollege } from '../config/tenant.js';
import { College, User } from '../models/index.js';
import { conflict, notFound } from '../utils/AppError.js';
import { isSharedEnding } from '../utils/domains.js';
import { audit } from './auditService.js';
import { officialCollege, officialDomains, saveOfficialReports } from './officialReportService.js';
import { ensureRoles } from './roleService.js';

/**
 * The domain that identifies a college: cse.iitx.ac.in gives iitx.ac.in when "ac.in" is allowed,
 * and college.edu gives itself. Null when the address is not under an allowed ending.
 */
export function collegeDomain(domain, allowed) {
  const matches = allowed.filter((entry) => domain === entry || domain.endsWith(`.${entry}`));
  const own = matches.filter((entry) => !isSharedEnding(entry)).sort((a, b) => a.length - b.length)[0];
  if (own) return own;
  const shared = matches.sort((a, b) => b.length - a.length)[0];
  if (!shared || domain === shared) return null;
  return `${domain.slice(0, -shared.length - 1).split('.').at(-1)}.${shared}`;
}

/**
 * The endings people may register with. When the site is open to many colleges (a shared ending such
 * as ac.in is allowed), colleges with official reports are welcome too, whatever their address ends in.
 */
export const registrationDomains = (allowed) => (allowed.some(isSharedEnding) ? [...allowed, ...officialDomains()] : allowed);

/** cse.iitx.ac.in, iitx.ac.in, ac.in, in */
const parents = (domain) => domain.split('.').map((_, i, parts) => parts.slice(i).join('.'));

export async function findCollegeByDomain(domain) {
  const candidates = parents(domain);
  const colleges = await College.find({ emailDomains: { $in: candidates } }).lean();
  const best = (college) => Math.min(...college.emailDomains.map((d) => candidates.indexOf(d)).filter((i) => i >= 0));
  return colleges.sort((a, b) => best(a) - best(b))[0] ?? null;
}

/** Creates a college with the standard job roles and any official reports, so it is useful straight away. */
export async function createCollege(data, actor) {
  const _id = new mongoose.Types.ObjectId();
  return runInCollege(_id, () =>
    withTransaction(async (session) => {
      if (await College.exists({ emailDomains: { $in: data.emailDomains } }).session(session)) {
        throw conflict('Another college already uses this email domain');
      }
      const [college] = await College.create([{ ...data, _id }], { session });
      await ensureRoles(session);
      const official = data.isDemo ? null : officialCollege(...data.emailDomains);
      if (official) await saveOfficialReports(official, session);
      await audit({ session, actor, action: 'college.create', entityType: 'College', entity: college, updated: college });
      return college;
    }));
}

/** The college at this domain if we have official reports for it, created when needed. Otherwise null. */
export async function ensureOfficialCollege(domain) {
  const official = officialCollege(...parents(domain));
  if (!official) return null;
  return (await findCollegeByDomain(domain)) ?? createCollege(official.details);
}

/** The college an address belongs to. The first person from an unknown college supplies its name. */
export async function collegeForEmail(email, allowed, name) {
  const domain = email.split('@')[1];
  const own = collegeDomain(domain, allowed);
  if (!own) return null;
  const existing = await findCollegeByDomain(domain);
  if (existing) return existing;
  try {
    return (await ensureOfficialCollege(domain)) ?? (await createCollege({ name, emailDomains: [own] }));
  } catch (error) {
    // Two people from the same new college registered at the same moment.
    const created = await findCollegeByDomain(domain);
    if (created) return created;
    throw error;
  }
}

export async function listColleges() {
  const [colleges, users] = await Promise.all([
    College.find().select('-__v').sort({ name: 1 }).lean(),
    User.aggregate([{ $group: { _id: '$collegeId', users: { $sum: 1 } } }]),
  ]);
  const counts = new Map(users.map((u) => [String(u._id), u.users]));
  return colleges.map((c) => ({ ...c, users: counts.get(String(c._id)) ?? 0 }));
}

export async function updateCollege(id, data, actor) {
  if (!(await College.exists({ _id: id }))) throw notFound('College');
  // Logged in the history of the college that changed, whichever one the admin has open.
  return runInCollege(id, () =>
    withTransaction(async (session) => {
      const college = await College.findById(id).session(session);
      if (!college) throw notFound('College');
      if (data.emailDomains && (await College.exists({ _id: { $ne: id }, emailDomains: { $in: data.emailDomains } }).session(session))) {
        throw conflict('Another college already uses this email domain');
      }
      const previous = college.toObject();
      college.set(data);
      await college.save({ session });
      await audit({ session, actor, action: 'college.update', entityType: 'College', entity: college, previous, updated: college });
      return college;
    }));
}

/** Changes which college a platform admin is working on. */
export async function openCollege(id, user) {
  if (!(await College.exists({ _id: id }))) throw notFound('College');
  user.collegeId = id;
  await user.save();
  return user;
}
