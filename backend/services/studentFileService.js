import { MARK_KINDS, REQUIRED_KINDS, ROLES, STUDENT_FILE_KINDS } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { AcademicRecord, Application, StudentFile, User } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { documentType, imageType, safeFileName } from '../utils/files.js';

const FIELDS = 'studentId kind semester educationId title fileName contentType size isPrimary createdAt';
const uncheckMarks = (studentId, session) => AcademicRecord.updateOne({ studentId }, { verifiedAt: null }, { session });

export const listFiles = (studentIds, session = null) =>
  StudentFile.find({ studentId: { $in: studentIds }, removedAt: null }).select(FIELDS).sort({ isPrimary: -1, createdAt: -1 }).session(session).lean();

/** What a student must still add before applying: [{ kind, label }]. Every finished semester needs both scores. */
export const missingFiles = (files, record) => [
  ...REQUIRED_KINDS.filter((kind) => !files.some((f) => f.kind === kind)).map((kind) => ({ kind, label: STUDENT_FILE_KINDS[kind].label })),
  ...(record?.currentSemester && record.semesters.every((s) => s.sgpa !== null && s.cgpa !== null) ? [] : [{ kind: 'semesters', label: 'Semester wise scores' }]),
];

export function uploadFile({ kind, title, fileName, semester = null, educationId = null }, data, user) {
  if (!Buffer.isBuffer(data) || !data.length) throw badRequest('Choose a file to upload');
  const type = documentType(data);
  if (!type) throw badRequest('Upload a PDF or Word file (.pdf, .doc or .docx, without macros)');
  const { max, label } = STUDENT_FILE_KINDS[kind];
  return withTransaction(async (session) => {
    // One upload at a time per student, so two sent together cannot both pass the limit.
    await User.updateOne({ _id: user._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
    if (educationId && !(await AcademicRecord.exists({ studentId: user._id, 'educations._id': educationId }).session(session))) throw notFound('Education');
    const held = await StudentFile.find({ studentId: user._id, kind, semester, educationId, removedAt: null }).select('_id').session(session).lean();
    if (max === 1 || semester || educationId) await StudentFile.deleteMany({ _id: { $in: held.map((f) => f._id) } }, { session });
    else if (held.length >= max) throw conflict(`You can keep ${max} files here. Remove one first.`);
    const name = safeFileName(fileName, type.extension);
    const [file] = await StudentFile.create([{ studentId: user._id, kind, semester, educationId, title: title || (semester ? `Semester ${semester} grade sheet` : label), fileName: name, contentType: type.contentType, size: data.length, data }], { session });
    if (MARK_KINDS.includes(kind)) await uncheckMarks(user._id, session);
    const { data: bytes, __v, removedAt, collegeId, ...rest } = file.toObject();
    return rest;
  });
}

/** Students reach their own files, the placement cell those of its college. Anything else does not exist. */
export async function readFile(id, user) {
  const file = await StudentFile.findOne({ _id: id, ...(user.role !== ROLES.ADMIN && { studentId: user._id }) }).select('+data');
  if (!file) throw notFound('File');
  return file;
}

const PERCENT_OF = { tenth: 'tenthPercent', twelfth: 'twelfthPercent' };
const BLANK = { sgpa: null, cgpa: null, ongoingBacklogs: null, totalBacklogs: null };

/** Marks go with the marksheet they came from. What another grade sheet still covers is kept. */
async function clearMarks(file, session) {
  const record = await AcademicRecord.findOne({ studentId: file.studentId }).session(session);
  if (!record) return;
  if (PERCENT_OF[file.kind]) {
    record.set(PERCENT_OF[file.kind], null);
    record.educations = record.educations.filter((e) => e.level !== file.kind);
  } else if (file.kind === 'btech') {
    const left = await StudentFile.find({ studentId: file.studentId, kind: 'btech', removedAt: null }).select('semester').session(session).lean();
    if (left.some((f) => !f.semester)) return;
    const hasOwn = (n) => left.some((f) => f.semester === n);
    const goes = (n) => (file.semester ? n === file.semester : !hasOwn(n));
    const rows = record.toObject().semesters.map((row, i) => (goes(i + 1) ? BLANK : row));
    const semesters = rows.slice(0, rows.findLastIndex((row, i) => row.sgpa !== null || row.cgpa !== null || hasOwn(i + 1)) + 1);
    const open = semesters.map((s) => s.ongoingBacklogs).filter((n) => n !== null);
    record.set({
      ...(rows.length && { semesters, currentSemester: semesters.length ? semesters.length + 1 : null }),
      cgpa: semesters.findLast((s) => s.cgpa !== null)?.cgpa ?? null, activeBacklogs: open.length ? open.reduce((sum, n) => sum + n, 0) : null,
    });
  }
  await record.save({ session });
}

export function removeFile(id, user) {
  return withTransaction(async (session) => {
    // Applying takes the same lock, so a resume cannot vanish while it is being sent.
    await User.updateOne({ _id: user._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
    const file = await StudentFile.findOne({ _id: id, studentId: user._id, removedAt: null }).session(session);
    if (!file) throw notFound('File');
    if (await Application.exists({ resumeId: id }).session(session)) await StudentFile.updateOne({ _id: id }, { removedAt: new Date() }, { session });
    else await StudentFile.deleteOne({ _id: id }, { session });
    if (MARK_KINDS.includes(file.kind)) {
      await clearMarks(file, session);
      await uncheckMarks(user._id, session);
    }
  });
}

export function setPrimary(id, user) {
  return withTransaction(async (session) => {
    await User.updateOne({ _id: user._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
    if (!(await StudentFile.exists({ _id: id, studentId: user._id, kind: 'resume', removedAt: null }).session(session))) throw notFound('Resume');
    await StudentFile.updateMany({ studentId: user._id, isPrimary: true }, { isPrimary: false }, { session });
    await StudentFile.updateOne({ _id: id }, { isPrimary: true }, { session });
  });
}

export async function savePhoto(data, user) {
  if (!Buffer.isBuffer(data) || !data.length) throw badRequest('Choose a photo to upload');
  const photoType = imageType(data);
  if (!photoType) throw badRequest('Upload a JPG, PNG or WebP photo');
  return User.findByIdAndUpdate(user._id, { photo: data, photoType, photoAt: new Date() }, { returnDocument: 'after' });
}

export const removePhoto = (user) => User.findByIdAndUpdate(user._id, { $unset: { photo: '', photoType: '', photoAt: '' } }, { returnDocument: 'after' });

export async function readPhoto(id, user) {
  const own = String(user._id) === id;
  if (!own && user.role !== ROLES.ADMIN) throw notFound('Photo');
  const found = await User.findOne({ _id: id, ...(!own && { collegeId: currentCollege() }) }).select('+photo photoType');
  if (!found?.photo) throw notFound('Photo');
  return found;
}
