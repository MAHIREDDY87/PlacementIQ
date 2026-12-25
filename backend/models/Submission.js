import mongoose from 'mongoose';
import { SUBMISSION_STATUSES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const submissionSchema = new mongoose.Schema(
  {
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    companyName: { type: String, required: true, trim: true, maxlength: 120 },
    roleName: { type: String, trim: true, default: '', maxlength: 150 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: SUBMISSION_STATUSES, default: 'Pending', index: true },
    reviewNote: { type: String, trim: true, default: '', maxlength: 1000 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

submissionSchema.plugin(collegeOwned);

export const Submission = mongoose.model('Submission', submissionSchema);
