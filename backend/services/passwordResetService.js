import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { PasswordReset, User } from '../models/index.js';
import { AppError, badRequest } from '../utils/AppError.js';
import { hashPassword } from './authService.js';
import { canSendMail, sendMail } from './mailService.js';

const MINUTE = 60e3;
const VALID_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

const hashCode = (userId, code) => createHmac('sha256', env.jwtSecret).update(`reset:${userId}:${code}`).digest('hex');
const matches = (a, b) => timingSafeEqual(Buffer.from(a), Buffer.from(b));

const message = (code) => ({
  subject: `${code} is your PlacementIQ code`,
  text: `Your code to set a new PlacementIQ password is ${code}\n\nIt works for ${VALID_MINUTES} minutes. Do not share it with anyone.\n\nIf you did not ask for this, ignore this email. Your password stays the same.`,
  html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1c1c28"><p>Your code to set a new PlacementIQ password is</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p><p>It works for ${VALID_MINUTES} minutes. Do not share it with anyone.</p><p>If you did not ask for this, ignore this email. Your password stays the same.</p></div>`,
});

/**
 * Emails a code, or says why it cannot. Creating an account already shows whether an email is taken,
 * so hiding it here would only leave people waiting for a code that never comes.
 */
export async function requestReset({ email }) {
  if (!canSendMail()) throw new AppError(503, 'Passwords cannot be reset by email yet. Contact your placement cell.');
  const user = await User.findOne({ email, isActive: true, isDemo: { $ne: true } });
  if (!user) throw new AppError(404, 'There is no account with this email. Check the spelling, or create an account.');
  const now = Date.now();
  const last = await PasswordReset.findOne({ userId: user._id }).lean();
  const isSameHour = last && now - last.windowStart < 60 * MINUTE;
  // The code sent a moment ago still works.
  if (last && now - last.sentAt < MINUTE - 5000) return;
  if (isSameHour && last.sends >= MAX_SENDS_PER_HOUR) throw new AppError(429, 'Too many codes were sent to this email. Try again in an hour.');
  const code = String(randomInt(1e6)).padStart(6, '0');
  const next = {
    codeHash: hashCode(user._id, code), expiresAt: new Date(now + VALID_MINUTES * MINUTE), attempts: 0, sentAt: new Date(now),
    sends: isSameHour ? last.sends + 1 : 1, windowStart: isSameHour ? last.windowStart : new Date(now),
  };
  // Two requests at the same moment send one email: the second finds sentAt changed, or the record already there.
  if (last) {
    if (!(await PasswordReset.updateOne({ _id: last._id, sentAt: last.sentAt }, next)).modifiedCount) return;
  } else {
    try {
      await PasswordReset.create({ userId: user._id, ...next });
    } catch (error) {
      if (error.code === 11000) return;
      throw error;
    }
  }
  try {
    await sendMail({ to: user.email, ...message(code) });
  } catch (error) {
    // The reason is for whoever runs the site. Trying again at once is allowed.
    console.error('Password reset email was not sent.', error.message);
    await PasswordReset.deleteOne({ userId: user._id });
    throw new AppError(502, 'The email could not be sent. Try again later, or contact your placement cell.');
  }
}

export async function resetPassword({ email, code, newPassword }) {
  const wrong = () => badRequest('This code is wrong or has expired', [{ field: 'code', message: 'This code is wrong or has expired' }]);
  const user = await User.findOne({ email, isActive: true }).select('+password +tokenVersion');
  if (!user) throw wrong();
  // Counted before it is compared, so guesses sent together cannot pass the limit.
  const reset = await PasswordReset.findOneAndUpdate(
    { userId: user._id, codeHash: { $ne: null }, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
  );
  if (!reset || !matches(reset.codeHash, hashCode(user._id, code))) throw wrong();
  // A code works once.
  if (!(await PasswordReset.updateOne({ _id: reset._id, codeHash: reset.codeHash }, { codeHash: null })).modifiedCount) throw wrong();
  user.password = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();
}
