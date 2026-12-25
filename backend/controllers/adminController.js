import * as userService from '../services/userService.js';
import { listAuditLogs } from '../services/auditService.js';
import { getAllowedEmailDomains, updateSettings } from '../services/settingsService.js';

export const listUsers = async (req, res) => res.json(await userService.listUsers(req.valid.query, req.user));
export const createUser = async (req, res) => res.status(201).json(await userService.createUser(req.valid.body, req.user));
export const updateUser = async (req, res) =>
  res.json(await userService.updateUser(req.valid.params.id, req.valid.body, req.user));
export async function removeUser(req, res) {
  await userService.deleteUser(req.valid.params.id, req.user);
  res.status(204).end();
}
export const auditLogs = async (req, res) => res.json(await listAuditLogs(req.valid.query));
export const getSettings = async (req, res) => res.json({ allowedEmailDomains: await getAllowedEmailDomains() });
export const saveSettings = async (req, res) => res.json(await updateSettings(req.valid.body, req.user));
