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
    // Everything a user sees belongs to this college. Platform admins can switch it.
    collegeId: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true, index: true },
    // Manages the list of colleges and who may register. Only set by the create-admin script.
    isPlatformAdmin: { type: Boolean, default: false },
    graduationYear: { type: Number, min: 2000, max: 2100 },
    isActive: { type: Boolean, default: true },
    // Raised on password change or deactivation so older sessions stop working.
    tokenVersion: { type: Number, default: 0, select: false },
    photo: { type: Buffer, select: false },
    photoType: String,
    photoAt: Date,
    bulletinSeenAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

userSchema.index({ department: 1, graduationYear: 1 });

export const User = mongoose.model('User', userSchema);
