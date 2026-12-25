import mongoose from 'mongoose';
import { DIFFICULTIES, SEASON_PATTERN, SUBMISSION_STATUSES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

/** A student's account of a company's rounds, shown to others once the placement cell approves it. */
const diarySchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyName: { type: String, required: true, trim: true, maxlength: 120 },
    jobTitle: { type: String, trim: true, default: '', maxlength: 150 },
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    rounds: { type: String, required: true, trim: true, maxlength: 5000 },
    tips: { type: String, trim: true, default: '', maxlength: 3000 },
    anonymous: { type: Boolean, default: true },
    status: { type: String, enum: SUBMISSION_STATUSES, default: 'Pending' },
  },
  { timestamps: true },
);

diarySchema.index({ collegeId: 1, status: 1, createdAt: -1 });
diarySchema.plugin(collegeOwned);

export const Diary = mongoose.model('Diary', diarySchema);
