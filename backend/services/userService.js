import { AcademicRecord, Application, Bulletin, Diary, StudentFile, StudentOffer, Submission, User } from '../models/index.js';
import { ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { hashPassword } from './authService.js';

/**
 * Accounts an admin may see and change: those of the open college. Platform admins are left out
 * for college admins, who could otherwise reset such a password and reach every college.
 */
const managedBy = (actor) => ({ collegeId: currentCollege(), ...(!actor.isPlatformAdmin && { isPlatformAdmin: { $ne: true } }) });

export function listUsers({ page, limit, sort, search, role, department }, actor) {
  const filter = { ...managedBy(actor), ...(role && { role }), ...(department && { department }) };
  if (search) filter.$or = [{ name: searchRegex(search) }, { email: searchRegex(search) }];
  return paginate(User, filter, { page, limit, sort: parseSort(sort), select: '-password -tokenVersion -__v' });
}

export async function createUser(data, actor) {
  const password = await hashPassword(data.password);
  return withTransaction(async (session) => {
    if (await User.exists({ email: data.email }).session(session)) throw conflict('An account with this email already exists');
    const [user] = await User.create([{ ...data, department: data.department ?? undefined, password, collegeId: currentCollege() }], { session });
    await audit({ session, actor, action: 'user.create', entityType: 'User', entity: user, updated: user });
    return User.findById(user._id).session(session);
  });
}

export async function updateUser(id, { password, ...data }, actor) {
  const isSelf = String(actor._id) === id;
  if (isSelf && (data.isActive === false || (data.role && data.role !== actor.role))) {
    throw badRequest('You cannot deactivate your own account or change your own role');
  }
  const hash = password && (await hashPassword(password));
  return withTransaction(async (session) => {
    const user = await User.findOne({ _id: id, ...managedBy(actor) }).select('+tokenVersion').session(session);
    if (!user) throw notFound('User');
    const previous = user.toObject();
    if (data.role === ROLES.ADMIN && user.role === ROLES.STUDENT && (await StudentOffer.exists({ studentId: id }).session(session))) {
      throw conflict('This student has placement offers, so the account must stay a student account');
    }
    if (data.email && (await User.exists({ email: data.email, _id: { $ne: id } }).session(session))) {
      throw conflict('Another account uses this email');
    }
    user.set({ ...data, ...(data.department === null && { department: undefined }) });
    if (user.role === ROLES.STUDENT && !user.department) throw badRequest('Department is required for students');
    if (hash) user.password = hash;
    if (hash || data.isActive === false) user.tokenVersion += 1;
    await user.save({ session });
    await audit({
      session, actor, action: 'user.update', entityType: 'User', entity: user, previous, updated: user,
      reason: hash ? 'Password reset' : '',
    });
    return User.findById(id).session(session);
  });
}

export function deleteUser(id, actor) {
  if (String(actor._id) === id) throw badRequest('You cannot delete your own account');
  return withTransaction(async (session) => {
    const user = await User.findOneAndUpdate({ _id: id, ...managedBy(actor) }, { $inc: { __v: 1 } }, { session });
    if (!user) throw notFound('User');
    if (await StudentOffer.exists({ studentId: id }).session(session)) {
      throw conflict('This student has placement offers. Deactivate the account instead to keep the record.');
    }
    await Submission.deleteMany({ submittedBy: id }, { session });
    for (const [model, field] of [[Application, 'studentId'], [AcademicRecord, 'studentId'], [StudentFile, 'studentId'], [Diary, 'authorId']]) {
      await model.deleteMany({ [field]: id }, { session });
    }
    await Bulletin.updateMany({ 'votes.studentId': id }, { $pull: { votes: { studentId: id } } }, { session });
    await user.deleteOne({ session });
    await audit({ session, actor, action: 'user.delete', entityType: 'User', entity: user, previous: user });
  });
}
