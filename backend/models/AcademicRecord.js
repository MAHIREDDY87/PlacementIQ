import mongoose from 'mongoose';
import { EDUCATION_LEVELS, EDUCATION_TYPES, SCORE_TYPES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const percent = { type: Number, min: 0, max: 100, default: null };
const backlogs = { type: Number, min: 0, default: null };
// Null when the grade sheet does not show it.
const points = { type: Number, min: 0, max: 10, default: null };
const text = { type: String, trim: true, default: '' };

/** A student's marks as they typed them. Null means "not filled in", never zero. The files are in StudentFile. */
const academicRecordSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    cgpa: { type: Number, min: 0, max: 10, default: null },
    // Finished semesters in order, first to last. The CGPA above is then the latest of these.
    // Backlogs belong to the semester of the failed course: still open, and ever failed.
    currentSemester: { type: Number, min: 1, max: 11, default: null },
    semesters: [{ _id: false, sgpa: points, cgpa: points, ongoingBacklogs: backlogs, totalBacklogs: backlogs }],
    program: text,
    branch: text,
    rollNumber: text,
    startYear: { type: Number, default: null },
    // Class 10, class 12 and anything else before this course. The two percentages above come from here.
    educations: [
      {
        level: { type: String, enum: EDUCATION_LEVELS, required: true },
        title: text,
        institution: text,
        board: text,
        program: text,
        branch: text,
        educationType: { type: String, enum: EDUCATION_TYPES, default: 'Full Time' },
        // Null when the marksheet did not show it and the student has not typed it yet.
        startYear: { type: Number, default: null },
        endYear: { type: Number, default: null },
        scoreType: { type: String, enum: SCORE_TYPES, required: true },
        obtained: { type: Number, min: 0, default: null },
        total: { type: Number, min: 0, default: null },
        percentage: percent,
      },
    ],
    gaps: [{ startYear: { type: Number, required: true }, endYear: { type: Number, required: true }, reason: text }],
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
