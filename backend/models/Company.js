import mongoose from 'mongoose';
import { COMPANY_TYPES, DRIVE_TYPES, RECORD_VERIFICATION, RECRUITMENT_STATUSES, SEASON_PATTERN, SOURCE_TYPES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';
import { normalize } from '../utils/text.js';

/**
 * One document is one company's recruitment drive in one placement season.
 * The same employer in another season is another document with the same normalizedName,
 * which is what all-time "unique companies" counts are based on.
 */
const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    normalizedName: { type: String, required: true },
    website: { type: String, trim: true, default: '' },
    logo: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    companyType: { type: String, enum: COMPANY_TYPES, required: true },
    visitDate: { type: Date, required: true },
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    driveType: { type: String, enum: DRIVE_TYPES, default: 'On-campus' },
    location: { type: String, trim: true, default: '' },
    recruitmentStatus: { type: String, enum: RECRUITMENT_STATUSES, default: 'Upcoming' },
    // Live counts shown in the tracker before final results are published.
    registeredCount: { type: Number, min: 0, default: null },
    participatedCount: { type: Number, min: 0, default: null },
    // Records saved before these fields existed have no source and count as unverified.
    sourceType: { type: String, enum: SOURCE_TYPES, default: 'Placement cell' },
    sourceName: { type: String, trim: true, default: '' },
    sourceUrl: { type: String, trim: true, default: '' },
    verification: { type: String, enum: RECORD_VERIFICATION, default: 'Pending verification' },
    verifiedAt: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

companySchema.pre('validate', function setNormalizedName() {
  if (this.name) this.normalizedName = normalize(this.name);
  if (this.verification !== 'Verified') this.verifiedAt = null;
  else this.verifiedAt ??= new Date();
});

companySchema.index({ collegeId: 1, normalizedName: 1, placementYear: 1 }, { unique: true });
companySchema.index({ collegeId: 1, placementYear: 1, recruitmentStatus: 1 });
companySchema.index({ collegeId: 1, visitDate: -1 });
companySchema.index({ collegeId: 1, placementYear: 1, visitDate: 1 });

companySchema.plugin(collegeOwned);

export const Company = mongoose.model('Company', companySchema);
