import mongoose from 'mongoose';
import { STUDENT_FILE_KINDS } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

/** A PDF or Word file a student uploaded. Only that student and their placement cell can read it. */
const studentFileSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: Object.keys(STUDENT_FILE_KINDS), required: true },
    // Set on a B.Tech grade sheet that belongs to one semester.
    semester: { type: Number, min: 1, max: 10, default: null },
    // Set on the marksheet of an education other than class 10 and 12.
    educationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    fileName: { type: String, required: true, maxlength: 150 },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
    // The resume offered first when applying. At most one per student.
    isPrimary: { type: Boolean, default: false },
    // A resume sent with an application is kept for the placement cell after the student removes it.
    removedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

studentFileSchema.plugin(collegeOwned);
studentFileSchema.index({ collegeId: 1, studentId: 1, kind: 1 });

export const StudentFile = mongoose.model('StudentFile', studentFileSchema);
