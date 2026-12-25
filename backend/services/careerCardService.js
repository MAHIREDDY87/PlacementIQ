import { ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { CareerCard, User } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';

const MARKS = ['cgpa', 'activeBacklogs', 'tenthPercent', 'twelfthPercent'];
const OPTIONS = { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true };

const present = (card) => {
  const { saved, __v, ...rest } = card.toObject();
  return rest;
};

export async function getOwnCard(user) {
  return present((await CareerCard.findOne({ studentId: user._id })) ?? new CareerCard({ studentId: user._id }));
}

export async function saveOwnCard(data, user) {
  return withTransaction(async (session) => {
    const card = (await CareerCard.findOne({ studentId: user._id }).session(session)) ?? new CareerCard({ studentId: user._id });
    if (MARKS.some((key) => key in data && data[key] !== card[key])) card.verifiedAt = null;
    card.set(data);
    await card.save({ session });
    return present(card);
  });
}

/** Students with their marks, for the placement cell to check. */
export async function listCards({ page, limit, search, show }) {
  const filter = { collegeId: currentCollege(), role: ROLES.STUDENT };
  if (search) filter.$or = [{ name: searchRegex(search) }, { email: searchRegex(search) }];
  if (show) {
    const ids = await CareerCard.distinct('studentId', { unchecked: { verifiedAt: null, cgpa: { $ne: null } }, hold: { hold: { $ne: '' } } }[show]);
    filter._id = { $in: ids };
  }
  const result = await paginate(User, filter, { page, limit, sort: { name: 1 }, select: 'name email department graduationYear' });
  const cards = await CareerCard.find({ studentId: { $in: result.items.map((u) => u._id) } }).select('-saved -__v').lean();
  return { ...result, items: result.items.map((u) => ({ ...u, card: cards.find((c) => c.studentId.equals(u._id)) ?? null })) };
}

export function reviewCard(studentId, { verified, hold }, actor) {
  return withTransaction(async (session) => {
    if (!(await User.exists({ _id: studentId, role: ROLES.STUDENT, collegeId: currentCollege() }).session(session))) throw notFound('Student');
    const set = { ...(verified !== undefined && { verifiedAt: verified ? new Date() : null }), ...(hold !== undefined && { hold }) };
    const card = await CareerCard.findOneAndUpdate({ studentId }, { $set: set }, { ...OPTIONS, session });
    await audit({ session, actor, action: 'careerCard.review', entityType: 'CareerCard', entity: card, updated: { studentId, ...set } });
    return present(card);
  });
}
