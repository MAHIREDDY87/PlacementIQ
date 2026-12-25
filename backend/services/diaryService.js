import { ROLES } from '../config/constants.js';
import { Diary } from '../models/index.js';
import { conflict, notFound } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';

export async function listDiaries({ page, limit, search, status, mine }, user) {
  const admin = user.role === ROLES.ADMIN;
  const filter = mine ? { authorId: user._id } : { status: admin && status ? status : 'Approved' };
  if (search) filter.$or = [{ companyName: searchRegex(search) }, { jobTitle: searchRegex(search) }];
  const result = await paginate(Diary, filter, { page, limit, sort: { createdAt: -1 }, select: '-__v', populate: [{ path: 'authorId', select: 'name department' }] });
  // Moderators see who wrote it; other students only when the writer agreed.
  return { ...result, items: result.items.map(({ authorId, ...d }) => ({ ...d, own: Boolean(authorId?._id.equals(user._id)), author: admin || !d.anonymous ? authorId?.name ?? null : null, department: authorId?.department ?? null })) };
}

export async function createDiary(data, user) {
  if ((await Diary.countDocuments({ authorId: user._id, status: 'Pending' })) >= 10) throw conflict('You have 10 diaries waiting for review. Wait for those first.');
  return Diary.create({ ...data, authorId: user._id });
}

export async function reviewDiary(id, status) {
  const diary = await Diary.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
  if (!diary) throw notFound('Diary');
  return diary;
}

export async function deleteDiary(id, user) {
  const own = user.role === ROLES.ADMIN ? {} : { authorId: user._id };
  if (!(await Diary.findOneAndDelete({ _id: id, ...own }))) throw notFound('Diary');
}
