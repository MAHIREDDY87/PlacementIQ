import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'placementiq_session';

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/api',
});

export function startSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion ?? 0 }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: `${env.sessionHours}h`,
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: env.sessionHours * 3600e3 });
}

export const endSession = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions());

export function readSessionToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}
