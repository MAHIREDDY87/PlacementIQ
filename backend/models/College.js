import mongoose from 'mongoose';
import { DEPARTMENTS } from '../config/constants.js';

const collegeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    // Addresses at these domains, and anything below them, belong to this college.
    emailDomains: { type: [String], required: true, validate: [(v) => v.length > 0, 'Add at least one email domain'] },
    // Null until the college chooses its own: DEFAULT_CIRCUITAL is used.
    circuitalDepartments: { type: [{ type: String, enum: DEPARTMENTS }], default: null },
    website: { type: String, trim: true, default: '' },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

collegeSchema.index({ emailDomains: 1 }, { unique: true });

export const College = mongoose.model('College', collegeSchema);
