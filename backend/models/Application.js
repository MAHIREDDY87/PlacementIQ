import mongoose from 'mongoose';
import { APPLICATION_STAGES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

/** One student's application to one opening, and how far it has gone. */
const applicationSchema = new mongoose.Schema(
  {
    openingId: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyRole', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    stage: { type: String, enum: APPLICATION_STAGES, default: 'Applied' },
    currentRound: { type: mongoose.Schema.Types.ObjectId, default: null },
    rounds: [{
      _id: false,
      roundId: { type: mongoose.Schema.Types.ObjectId, required: true },
      attendance: { type: String, enum: ['Present', 'Absent', null], default: null },
      outcome: { type: String, enum: ['Cleared', 'Not cleared', null], default: null },
    }],
    resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentFile', default: null },
    // Links from before resumes were uploaded.
    resumeUrl: { type: String, default: '' },
    answers: [{ _id: false, questionId: { type: mongoose.Schema.Types.ObjectId, required: true }, answer: { type: String, maxlength: 2000 } }],
    // Set when the placement cell added the student, which skips the eligibility rules.
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

applicationSchema.index({ openingId: 1, studentId: 1 }, { unique: true });
applicationSchema.index({ resumeId: 1 }, { sparse: true });
applicationSchema.index({ collegeId: 1, companyId: 1, stage: 1 });
applicationSchema.plugin(collegeOwned);

export const Application = mongoose.model('Application', applicationSchema);
