import mongoose from 'mongoose';
import { OFFER_STATUSES, SEASON_PATTERN, VERIFICATION_STATUSES } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const studentOfferSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    offerStatus: { type: String, enum: OFFER_STATUSES, default: 'Selected' },
    package: { type: Number, min: 0, required: true }, // LPA
    selectionDate: { type: Date, required: true },
    verificationStatus: { type: String, enum: VERIFICATION_STATUSES, default: 'Pending' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// One offer per student per company drive; a student may hold offers from many companies.
studentOfferSchema.index({ studentId: 1, companyId: 1 }, { unique: true });
studentOfferSchema.index({ collegeId: 1, placementYear: 1, verificationStatus: 1 });
studentOfferSchema.index({ collegeId: 1, placementYear: 1, selectionDate: 1 });
studentOfferSchema.index({ companyId: 1 });
studentOfferSchema.index({ roleId: 1 });

studentOfferSchema.plugin(collegeOwned);

export const StudentOffer = mongoose.model('StudentOffer', studentOfferSchema);
