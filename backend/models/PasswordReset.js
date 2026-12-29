import mongoose from 'mongoose';

/** The latest reset code of an account. The code itself is never stored, only a keyed hash. */
const passwordResetSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  codeHash: { type: String, default: null },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  // How many were sent since windowStart.
  sends: { type: Number, default: 0 },
  windowStart: { type: Date, required: true },
});
passwordResetSchema.index({ sentAt: 1 }, { expireAfterSeconds: 24 * 3600 });

export const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema);
