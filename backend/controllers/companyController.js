import { importCompanies } from '../services/companyImportService.js';
import * as companyService from '../services/companyService.js';
import { isAdmin } from '../middleware/auth.js';

export const list = async (req, res) =>
  res.json(await companyService.listCompanies(req.valid.query, { admin: isAdmin(req) }));
export const get = async (req, res) =>
  res.json(await companyService.getCompany(req.valid.params.id, { admin: isAdmin(req) }));
export const create = async (req, res) =>
  res.status(201).json(await companyService.createCompany(req.valid.body, req.user));
export const importSheet = async (req, res) => res.json(await importCompanies(req.valid.body, req.user));
export const update = async (req, res) =>
  res.json(await companyService.updateCompany(req.valid.params.id, req.valid.body, req.user));
export async function remove(req, res) {
  await companyService.deleteCompany(req.valid.params.id, req.user);
  res.status(204).end();
}
export const updateRecruitment = async (req, res) =>
  res.json(await companyService.updateRecruitment(req.valid.params.companyId, req.valid.body, req.user));

export const listAssociations = async (req, res) => res.json(await companyService.listAssociations(req.valid.query, { admin: isAdmin(req) }));
export const createAssociation = async (req, res) =>
  res.status(201).json(await companyService.createAssociation(req.valid.body, req.user));
export const updateAssociation = async (req, res) =>
  res.json(await companyService.updateAssociation(req.valid.params.id, req.valid.body, req.user));
export async function removeAssociation(req, res) {
  await companyService.deleteAssociation(req.valid.params.id, req.user);
  res.status(204).end();
}
