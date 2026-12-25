import * as resultService from '../services/resultService.js';
import { isAdmin } from '../middleware/auth.js';

export const list = async (req, res) => res.json(await resultService.listResults(req.valid.query, { admin: isAdmin(req) }));
export const get = async (req, res) =>
  res.json(await resultService.getResultByCompany(req.valid.params.companyId, { admin: isAdmin(req) }));
export const create = async (req, res) => res.status(201).json(await resultService.createResult(req.valid.body, req.user));
export const update = async (req, res) =>
  res.json(await resultService.updateResult(req.valid.params.id, req.valid.body, req.user));
export const verify = async (req, res) => res.json(await resultService.verifyResult(req.valid.params.id, req.user));
export const publish = async (req, res) => res.json(await resultService.publishResult(req.valid.params.id, req.user));
export const unpublish = async (req, res) =>
  res.json(await resultService.unpublishResult(req.valid.params.id, req.valid.body.reason, req.user));
