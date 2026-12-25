import mongoose from 'mongoose';
import { SEASON_PATTERN } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

/**
 * A finished month's figures as they stood when the placement cell closed it. Pages keep showing
 * figures from the records, and use this to point out anything that changed afterwards.
 */
const monthlySnapshotSchema = new mongoose.Schema(
  {
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    figures: { type: Map, of: { type: Number, default: null }, required: true },
    closedAt: { type: Date, required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, default: '' },
  },
  { timestamps: true },
);

monthlySnapshotSchema.plugin(collegeOwned);
monthlySnapshotSchema.index({ collegeId: 1, placementYear: 1, month: 1 }, { unique: true });

export const MonthlySnapshot = mongoose.model('MonthlySnapshot', monthlySnapshotSchema);
