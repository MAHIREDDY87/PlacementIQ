import mongoose from 'mongoose';

/** Single document holding admin-editable settings. */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    allowedEmailDomains: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const Setting = mongoose.model('Setting', settingSchema);
