import { ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { AcademicRecord, User } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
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

export async function getOwnMarks(user) {
  return present((await AcademicRecord.findOne({ studentId: user._id })) ?? new AcademicRecord({ studentId: user._id }));
}

export async function saveOwnMarks(data, user) {
  return withTransaction(async (session) => {
    const record = (await AcademicRecord.findOne({ studentId: user._id }).session(session)) ?? new AcademicRecord({ studentId: user._id });
    if (record.semesters.length) data = { ...data, cgpa: record.semesters.at(-1).cgpa };
    if (MARKS.some((key) => key in data && data[key] !== record[key])) record.verifiedAt = null;
    record.set(data);
    await record.save({ session });
    return present(record);
  });
}

export function saveSemesters({ currentSemester, semesters }, user) {
  return withTransaction(async (session) => {
    const record = (await AcademicRecord.findOne({ studentId: user._id }).session(session)) ?? new AcademicRecord({ studentId: user._id });
    record.set({ currentSemester, semesters, ...(semesters.length && { cgpa: semesters.at(-1).cgpa }) });
    if (record.isModified('semesters') || record.isModified('cgpa')) record.verifiedAt = null;
    await record.save({ session });
    return present(record);
  });
}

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
