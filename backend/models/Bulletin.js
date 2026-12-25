import mongoose from 'mongoose';
import { DEPARTMENTS } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

/** A message from the placement cell. Empty lists mean everybody. */
const bulletinSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    departments: { type: [{ type: String, enum: DEPARTMENTS }], default: [] },
    graduationYears: { type: [Number], default: [] },
    // Only people who applied to this opening see it.
    openingId: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyRole', default: null },
    pinned: { type: Boolean, default: false },
    // With choices, the message is also a question that each student answers once.
    choices: { type: [{ type: String, trim: true, maxlength: 100 }], default: [] },
    votes: [{ _id: false, studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, choice: Number }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

bulletinSchema.index({ collegeId: 1, createdAt: -1 });
bulletinSchema.plugin(collegeOwned);

export const Bulletin = mongoose.model('Bulletin', bulletinSchema);
