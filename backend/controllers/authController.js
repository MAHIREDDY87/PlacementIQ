import * as authService from '../services/authService.js';
import { hasMailService } from '../services/mailService.js';
import { requestReset, resetPassword } from '../services/passwordResetService.js';
import { endSession, startSession } from '../services/sessionService.js';

export async function register(req, res) {
  const user = await authService.register(req.valid.body);
  startSession(res, user);
  res.status(201).json({ user: await authService.publicUser(user) });
}

export async function login(req, res) {
  const user = await authService.login(req.valid.body);
  startSession(res, user);
  res.json({ user: await authService.publicUser(user) });
}

export function logout(req, res) {
  endSession(res);
  res.status(204).end();
}

export async function me(req, res) {
  res.json({ user: await authService.publicUser(req.user) });
}

export async function changePassword(req, res) {
  const user = await authService.changePassword(req.user._id, req.valid.body);
  // Other devices are signed out; this one continues with a fresh session.
  startSession(res, user);
  res.status(204).end();
}

export async function forgotPassword(req, res) {
  await requestReset(req.valid.body);
  // False on a developer's computer without an email service, where the code is only printed.
  res.json({ emailed: hasMailService() });
}

export async function reset(req, res) {
  await resetPassword(req.valid.body);
  endSession(res);
  res.status(204).end();
}
