import { Router } from 'express';
import * as controller from '../controllers/companyController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { companyIdParams, idParams } from '../validators/common.js';
import * as schema from '../validators/companyValidators.js';

export const companyRoutes = Router()
  .get('/', validate({ query: schema.listCompaniesQuery }), controller.list)
  .post('/', requireAdmin, validate({ body: schema.createCompanyBody }), controller.create)
  .post('/import', requireAdmin, validate({ body: schema.importCompaniesBody }), controller.importSheet)
  .get('/:id', validate({ params: idParams }), controller.get)
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.updateCompanyBody }), controller.update)
  .delete('/:id', requireAdmin, validate({ params: idParams }), controller.remove);

export const companyRoleRoutes = Router()
  .get('/', validate({ query: schema.listCompanyRolesQuery }), controller.listAssociations)
  .post('/', requireAdmin, validate({ body: schema.createCompanyRoleBody }), controller.createAssociation)
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.updateCompanyRoleBody }), controller.updateAssociation)
  .delete('/:id', requireAdmin, validate({ params: idParams }), controller.removeAssociation);

export const recruitmentRoutes = Router()
  .get('/', validate({ query: schema.listCompaniesQuery }), controller.list)
  .put('/:companyId/status', requireAdmin, validate({ params: companyIdParams, body: schema.updateStatusBody }), controller.updateRecruitment);
