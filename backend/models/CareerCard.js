import mongoose from 'mongoose';
import { collegeOwned } from '../config/tenant.js';

const percent = { type: Number, min: 0, max: 100, default: null };
const text = { type: String, trim: true, default: '' };

/** What a student tells the placement cell about themselves. Null means "not filled in", never zero. */
const careerCardSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    cgpa: { type: Number, min: 0, max: 10, default: null },
    activeBacklogs: { type: Number, min: 0, default: null },
    tenthPercent: percent,
    twelfthPercent: percent,
    phone: text,
    about: text,
    skills: { type: [String], default: [] },
    links: { linkedin: text, github: text, portfolio: text },
    resumes: [{ _id: false, label: text, url: text }],
    projects: [{ _id: false, title: text, detail: text, url: text }],
    experience: [{ _id: false, organisation: text, role: text, period: text, detail: text }],
    saved: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CompanyRole' }],
    // Set by the placement cell. Changing a mark removes the check.
    verifiedAt: { type: Date, default: null },
    hold: text,
  },
  { timestamps: true },
);

careerCardSchema.plugin(collegeOwned);

export const CareerCard = mongoose.model('CareerCard', careerCardSchema);
