import { publicUser } from '../services/authService.js';
import * as collegeService from '../services/collegeService.js';
import { listOfficialReports } from '../services/officialReportService.js';

export const list = async (req, res) => res.json({ items: await collegeService.listColleges() });
export const create = async (req, res) => res.status(201).json(await collegeService.createCollege(req.valid.body, req.user));
export const update = async (req, res) =>
  res.json(await collegeService.updateCollege(req.valid.params.id, req.valid.body, req.user));
export const open = async (req, res) =>
  res.json({ user: await publicUser(await collegeService.openCollege(req.valid.body.collegeId, req.user)) });

export const officialReports = async (req, res) => res.json({ items: await listOfficialReports() });
