import mongoose from 'mongoose';
import { DEPARTMENTS, RESULT_STATUSES, SEASON_PATTERN } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const optionalNumber = { type: Number, min: 0, default: null };
const userRef = { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null };

const placementResultSchema = new mongoose.Schema(
  {
    // A company document is already season-specific, so there is one result per company.
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    status: { type: String, enum: RESULT_STATUSES, default: 'Draft' },
    totalRegistered: optionalNumber,
    totalParticipated: optionalNumber,
    totalSelected: optionalNumber,
    roleResults: {
      type: [
        {
          _id: false,
          roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
          selectedCount: { type: Number, min: 0, required: true },
          package: optionalNumber,
          highestPackage: optionalNumber,
          averagePackage: optionalNumber,
        },
      ],
      default: [],
    },
    // Optional. For past seasons whose students have no accounts here, so no offers can be recorded.
    departmentResults: {
      type: [{ _id: false, department: { type: String, enum: DEPARTMENTS, required: true }, selectedCount: { type: Number, min: 0, required: true } }],
      default: [],
    },
    highestPackage: optionalNumber,
    averagePackage: optionalNumber,
    recruitmentCompletedAt: { type: Date, default: null },
    resultsPublishedAt: { type: Date, default: null },
    verifiedBy: userRef,
    verifiedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

placementResultSchema.index({ collegeId: 1, placementYear: 1, status: 1 });

placementResultSchema.plugin(collegeOwned);

export const PlacementResult = mongoose.model('PlacementResult', placementResultSchema);
