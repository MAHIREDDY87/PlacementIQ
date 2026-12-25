import { Router } from 'express';
import * as controller from '../controllers/roleController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createRoleBody, listRolesQuery, updateRoleBody } from '../validators/roleValidators.js';

export const roleRoutes = Router()
  .get('/', validate({ query: listRolesQuery }), controller.list)
  .post('/', requireAdmin, validate({ body: createRoleBody }), controller.create)
  .get('/:id', validate({ params: idParams }), controller.get)
  .put('/:id', requireAdmin, validate({ params: idParams, body: updateRoleBody }), controller.update)
  .delete('/:id', requireAdmin, validate({ params: idParams }), controller.remove);
