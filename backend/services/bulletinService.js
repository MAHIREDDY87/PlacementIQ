import { ROLES } from '../config/constants.js';
import { Application, Bulletin, CompanyRole, User } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';

async function visibleTo(user) {
  if (user.role === ROLES.ADMIN) return {};
  const applied = await Application.distinct('openingId', { studentId: user._id, stage: { $ne: 'Withdrawn' } });
  return {
    $and: [
      { $or: [{ departments: { $size: 0 } }, { departments: user.department }] },
      { $or: [{ graduationYears: { $size: 0 } }, { graduationYears: user.graduationYear ?? 0 }] },
      { openingId: { $in: [null, ...applied] } },
    ],
  };
}

/** Totals only, never who chose what. Students see them after answering. */
function present({ votes, __v, ...bulletin }, user) {
  const own = votes.find((v) => v.studentId.equals(user._id));
  const counted = user.role === ROLES.ADMIN || own;
  return {
    ...bulletin,
    myChoice: own?.choice ?? null,
    results: bulletin.choices.length && counted ? bulletin.choices.map((_, i) => votes.filter((v) => v.choice === i).length) : null,
  };
}

export async function listBulletins({ page, limit }, user) {
  const result = await paginate(Bulletin, await visibleTo(user), { page, limit, sort: { pinned: -1, createdAt: -1 }, populate: [{ path: 'openingId', select: 'originalJobTitle' }] });
  return { ...result, items: result.items.map((b) => present(b, user)) };
}

export const unreadCount = async (user) => ({
  unread: await Bulletin.countDocuments({ ...(await visibleTo(user)), ...(user.bulletinSeenAt && { createdAt: { $gt: user.bulletinSeenAt } }), createdBy: { $ne: user._id } }),
});
export const markSeen = (user) => User.updateOne({ _id: user._id }, { bulletinSeenAt: new Date() }, { timestamps: false });

async function assertOpening(id) {
  if (id && !(await CompanyRole.exists({ _id: id }))) throw notFound('Opening');
}

export async function createBulletin(data, actor) {
  await assertOpening(data.openingId);
  return present((await Bulletin.create({ ...data, createdBy: actor._id })).toObject(), actor);
}

export async function updateBulletin(id, data, actor) {
  const bulletin = await Bulletin.findById(id);
  if (!bulletin) throw notFound('Message');
  await assertOpening(data.openingId);
  if (data.choices && bulletin.votes.length && data.choices.join('\n') !== bulletin.choices.join('\n')) throw conflict('Students have already answered, so the choices cannot change');
  bulletin.set(data);
  await bulletin.save();
  return present(bulletin.toObject(), actor);
}

export async function deleteBulletin(id) {
  if (!(await Bulletin.findByIdAndDelete(id))) throw notFound('Message');
}

export async function answer(id, choice, user) {
  const bulletin = await Bulletin.findOne({ _id: id, ...(await visibleTo(user)) }).lean();
  if (!bulletin) throw notFound('Message');
  if (choice >= bulletin.choices.length) throw badRequest('Choose one of the answers');
  const saved = await Bulletin.findOneAndUpdate(
    { _id: id, 'votes.studentId': { $ne: user._id } }, { $push: { votes: { studentId: user._id, choice } } }, { returnDocument: 'after', timestamps: false },
  ).lean();
  if (!saved) throw conflict('You have already answered');
  return present(saved, user);
}
