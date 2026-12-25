import mongoose from 'mongoose';
import { collegeOwned } from '../config/tenant.js';

const percent = { type: Number, min: 0, max: 100, default: null };
const text = { type: String, trim: true, default: '' };

/** A student's marks as they typed them. Null means "not filled in", never zero. The files are in StudentFile. */
const academicRecordSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    cgpa: { type: Number, min: 0, max: 10, default: null },
    // Finished semesters in order, first to last. The CGPA above is then the latest of these.
    currentSemester: { type: Number, min: 1, max: 10, default: null },
    semesters: [{ _id: false, sgpa: { type: Number, min: 0, max: 10, required: true }, cgpa: { type: Number, min: 0, max: 10, required: true } }],
    activeBacklogs: { type: Number, min: 0, default: null },
    tenthPercent: percent,
    twelfthPercent: percent,
    phone: text,
    saved: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CompanyRole' }],
    // Set by the placement cell. Changing a mark or its file removes the check.
    verifiedAt: { type: Date, default: null },
    hold: text,
  },
  // The collection keeps its first name, so records saved earlier are still found.
  { timestamps: true, collection: 'careercards' },
);

academicRecordSchema.plugin(collegeOwned);

export const AcademicRecord = mongoose.model('AcademicRecord', academicRecordSchema);
