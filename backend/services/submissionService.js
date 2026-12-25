import { Submission } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { audit } from './auditService.js';

export async function createSubmission(data, user) {
  const pending = await Submission.countDocuments({ submittedBy: user._id, status: 'Pending' });
  if (pending >= 10) throw conflict('You have 10 submissions waiting for review. Wait for those first.');
  return Submission.create({ ...data, submittedBy: user._id });
}

export const listOwnSubmissions = (userId) =>
  Submission.find({ submittedBy: userId }).select('-__v -submittedBy -reviewedBy').sort({ createdAt: -1 }).lean();

export function listSubmissions({ page, limit, sort, status }) {
  return paginate(Submission, status ? { status } : {}, {
    page, limit, sort: parseSort(sort), select: '-__v',
    populate: [{ path: 'submittedBy', select: 'name email' }, { path: 'reviewedBy', select: 'name' }],
  });
}

/** Approval records the decision. Official data is still entered by an admin, never copied over. */
export function reviewSubmission(id, { status, reviewNote = '' }, actor) {
  return withTransaction(async (session) => {
    const submission = await Submission.findById(id).session(session);
    if (!submission) throw notFound('Submission');
    if (submission.status !== 'Pending') throw conflict('This submission has already been reviewed');
    const previous = submission.toObject();
    submission.set({ status, reviewNote, reviewedBy: actor._id, reviewedAt: new Date() });
    await submission.save({ session });
    await audit({ session, actor, action: 'submission.review', entityType: 'Submission', entity: submission, previous, updated: submission });
    return submission;
  });
}
