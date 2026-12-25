import mongoose from 'mongoose';
import { DEPARTMENTS, ROLES } from '../config/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.STUDENT, index: true },
    department: {
      type: String,
      enum: DEPARTMENTS,
      required: function required() {
        return this.role === ROLES.STUDENT;
      },
    },
    // Asked for at registration. Admins and older accounts may not have one.
    collegeName: { type: String, trim: true, maxlength: 150, default: '' },
    graduationYear: { type: Number, min: 2000, max: 2100 },
    isActive: { type: Boolean, default: true },
    // Raised on password change or deactivation so older sessions stop working.
    tokenVersion: { type: Number, default: 0, select: false },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

userSchema.index({ department: 1, graduationYear: 1 });

export const User = mongoose.model('User', userSchema);
