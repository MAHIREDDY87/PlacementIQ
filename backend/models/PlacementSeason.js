import mongoose from 'mongoose';
import { DEPARTMENTS, SEASON_PATTERN } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const placementSeasonSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, match: SEASON_PATTERN },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: false },
    // Denominators for placement percentage. A missing department means "unknown", never zero.
    eligibleStudents: {
      type: [
        {
          _id: false,
          department: { type: String, enum: DEPARTMENTS, required: true },
          count: { type: Number, min: 0, required: true },
        },
      ],
      default: [],
    },
    // Limits on applying, checked for every application. Null means no limit.
    offerRules: {
      maxOffers: { type: Number, min: 1, default: null },
      upliftPercent: { type: Number, min: 0, default: null },
      maxActiveApplications: { type: Number, min: 1, default: null },
      note: { type: String, trim: true, default: '' },
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

placementSeasonSchema.index({ collegeId: 1, name: 1 }, { unique: true });
placementSeasonSchema.plugin(collegeOwned);

export const PlacementSeason = mongoose.model('PlacementSeason', placementSeasonSchema);
