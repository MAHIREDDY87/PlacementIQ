import { ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { AcademicRecord, StudentFile, User } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { listFiles } from './studentFileService.js';

const MARKS = ['cgpa', 'activeBacklogs', 'tenthPercent', 'twelfthPercent'];
const OPTIONS = { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true };

const present = (record) => {
  const { saved, __v, ...rest } = record.toObject();
  return rest;
};

/** The latest semester decides the CGPA. Active backlogs are those still open from any semester, when they were filled in. */
const fromLastSemester = (semesters) => {
  const cgpa = semesters.findLast((s) => (s.cgpa ?? null) !== null)?.cgpa;
  const open = semesters.map((s) => s.ongoingBacklogs ?? null).filter((n) => n !== null);
  return semesters.length ? { ...(cgpa !== undefined && { cgpa }), ...(open.length && { activeBacklogs: open.reduce((sum, n) => sum + n, 0) }) } : {};
};

export async function getOwnMarks(user) {
  return present((await AcademicRecord.findOne({ studentId: user._id })) ?? new AcademicRecord({ studentId: user._id }));
}

/** Changes the student's record. A changed mark, education or gap has to be checked again. */
function changeOwn(user, change) {
  return withTransaction(async (session) => {
    // One change at a time per student. Uploading a marksheet takes the same lock.
    await User.updateOne({ _id: user._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
    const record = (await AcademicRecord.findOne({ studentId: user._id }).session(session)) ?? new AcademicRecord({ studentId: user._id });
    await change(record, session);
    const percentOf = (level) => record.educations.find((e) => e.level === level)?.percentage;
    record.set({ tenthPercent: percentOf('tenth') ?? record.tenthPercent, twelfthPercent: percentOf('twelfth') ?? record.twelfthPercent });
    if (['semesters', 'educations', 'gaps', ...MARKS].some((key) => record.isModified(key))) record.verifiedAt = null;
    await record.save({ session });
    return present(record);
  });
}

export const saveOwnMarks = (data, user) => changeOwn(user, (record) => record.set({ ...data, ...fromLastSemester(record.semesters) }));

// Before the first results there is nothing to have a backlog in.
export const saveCourse = (data, user) => changeOwn(user, (record) => record.set({ ...data, ...(data.semesters.length ? fromLastSemester(data.semesters) : { activeBacklogs: record.activeBacklogs ?? 0 }) }));

const MOST = 10;
/** Updates the entry with this id, or adds a new one. */
function putEntry(list, { _id, ...data }, label) {
  if (_id) {
    const entry = list.id(_id);
    if (!entry) throw notFound(label);
    entry.set(data);
  } else {
    if (list.length >= MOST) throw conflict(`You can add ${MOST} at most`);
    list.push(data);
  }
}

export const saveEducation = (data, user) => changeOwn(user, (record) => {
  const existing = data._id && record.educations.id(data._id);
  // Class 10 and class 12 are there once each, and stay what they are.
  const same = data.level === 'other' ? null : record.educations.find((e) => e.level === data.level);
  if (existing && existing.level !== data.level) throw badRequest('This entry cannot change its level');
  const percentage = data.scoreType === 'Marks' && data.obtained !== null ? Math.round((data.obtained / data.total) * 10000) / 100 : data.percentage;
  const scores = data.scoreType === 'Percentage' ? { obtained: null, total: null } : {};
  putEntry(record.educations, { ...data, ...scores, percentage, _id: data._id ?? same?._id }, 'Education');
});

export const removeEducation = (id, user) => changeOwn(user, async (record, session) => {
  const entry = record.educations.id(id);
  if (!entry) throw notFound('Education');
  if (entry.level !== 'other') throw badRequest('Class 10 and class 12 cannot be removed');
  entry.deleteOne();
  await StudentFile.deleteMany({ studentId: user._id, educationId: id }, { session });
});

export const saveGap = (data, user) => changeOwn(user, (record) => putEntry(record.gaps, data, 'Gap'));

export const removeGap = (id, user) => changeOwn(user, (record) => {
  const entry = record.gaps.id(id);
  if (!entry) throw notFound('Gap');
  entry.deleteOne();
});

/** Students with their marks, for the placement cell to check. */
export async function listStudents({ page, limit, search, show }) {
  const filter = { collegeId: currentCollege(), role: ROLES.STUDENT };
  if (search) filter.$or = [{ name: searchRegex(search) }, { email: searchRegex(search) }];
  if (show) {
    const ids = await AcademicRecord.distinct('studentId', { unchecked: { verifiedAt: null, cgpa: { $ne: null } }, hold: { hold: { $ne: '' } } }[show]);
    filter._id = { $in: ids };
  }
  const result = await paginate(User, filter, { page, limit, sort: { name: 1 }, select: 'name email department graduationYear photoAt' });
  const ids = result.items.map((u) => u._id);
  const [marks, files] = await Promise.all([AcademicRecord.find({ studentId: { $in: ids } }).select('-saved -__v').lean(), listFiles(ids)]);
  return { ...result, items: result.items.map((u) => ({ ...u, marks: marks.find((m) => m.studentId.equals(u._id)) ?? null, files: files.filter((f) => f.studentId.equals(u._id)) })) };
}

export function reviewMarks(studentId, { verified, hold }, actor) {
  return withTransaction(async (session) => {
    if (!(await User.exists({ _id: studentId, role: ROLES.STUDENT, collegeId: currentCollege() }).session(session))) throw notFound('Student');
    const set = { ...(verified !== undefined && { verifiedAt: verified ? new Date() : null }), ...(hold !== undefined && { hold }) };
    const record = await AcademicRecord.findOneAndUpdate({ studentId }, { $set: set }, { ...OPTIONS, session });
    await audit({ session, actor, action: 'academicRecord.review', entityType: 'AcademicRecord', entity: record, updated: { studentId, ...set } });
    return present(record);
  });
}
