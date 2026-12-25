import mongoose from 'mongoose';
import { DEPARTMENTS } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';
import { normalize } from '../utils/text.js';

const companyRoleSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
    originalJobTitle: { type: String, required: true, trim: true, maxlength: 150 },
    normalizedJobTitle: { type: String, required: true },
    description: { type: String, trim: true, default: '' },
    // An empty list means every department is eligible.
    eligibleBranches: { type: [{ type: String, enum: DEPARTMENTS }], default: [] },
    minimumCGPA: { type: Number, min: 0, max: 10, default: null },
    activeBacklogsAllowed: { type: Number, min: 0, default: 0 },
    package: { type: Number, min: 0, default: null }, // LPA
    jobLocation: { type: String, trim: true, default: '' },
    applicationDeadline: { type: Date, default: null },
    requiredSkills: { type: [String], default: [] },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

companyRoleSchema.pre('validate', function setNormalized() {
  if (this.originalJobTitle) this.normalizedJobTitle = normalize(this.originalJobTitle);
});

// A company may open two differently titled jobs under one standardized role (two associations,
// one unique company), but never the same title twice for the same role.
companyRoleSchema.index({ companyId: 1, roleId: 1, normalizedJobTitle: 1 }, { unique: true });
companyRoleSchema.index({ roleId: 1 });

companyRoleSchema.plugin(collegeOwned);

export const CompanyRole = mongoose.model('CompanyRole', companyRoleSchema);
