import mongoose from 'mongoose';
import { DEPARTMENTS, JOB_TYPES, ROUND_KINDS } from '../config/constants.js';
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
    jobType: { type: String, enum: JOB_TYPES, default: 'Full time' },
    vacancies: { type: Number, min: 0, default: null },
    fixedPay: { type: Number, min: 0, default: null }, // LPA
    stipend: { type: Number, min: 0, default: null }, // rupees a month
    bond: { type: String, trim: true, default: '' },
    // Class 10 and 12 cutoffs in percent, and the batches that may apply (empty means all).
    minimumTenth: { type: Number, min: 0, max: 100, default: null },
    minimumTwelfth: { type: Number, min: 0, max: 100, default: null },
    graduationYears: { type: [Number], default: [] },
    // Off: the opening is only information here. On: students can apply in the app until the deadline.
    acceptsApplications: { type: Boolean, default: false },
    rounds: [{
      name: { type: String, required: true, trim: true, maxlength: 100 },
      kind: { type: String, enum: ROUND_KINDS, default: 'Other' },
      startsAt: { type: Date, default: null },
      venue: { type: String, trim: true, default: '' },
      link: { type: String, trim: true, default: '' },
      instructions: { type: String, trim: true, default: '' },
    }],
    questions: [{ text: { type: String, required: true, trim: true, maxlength: 300 }, required: { type: Boolean, default: true } }],
    attachments: [{ _id: false, label: { type: String, trim: true }, url: { type: String, trim: true } }],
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
companyRoleSchema.index({ collegeId: 1, eligibleBranches: 1 });

companyRoleSchema.plugin(collegeOwned);

export const CompanyRole = mongoose.model('CompanyRole', companyRoleSchema);
