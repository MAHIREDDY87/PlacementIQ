import { Router } from 'express';
import * as offers from '../controllers/offerController.js';
import * as results from '../controllers/resultController.js';
import * as seasons from '../controllers/seasonController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { companyIdParams, idParams } from '../validators/common.js';
import * as schema from '../validators/placementValidators.js';

export const seasonRoutes = Router()
  .get('/', seasons.list)
  .post('/', requireAdmin, validate({ body: schema.createSeasonBody }), seasons.create)
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.updateSeasonBody }), seasons.update)
  .delete('/:id', requireAdmin, validate({ params: idParams }), seasons.remove);

export const resultRoutes = Router()
  .get('/', validate({ query: schema.listResultsQuery }), results.list)
  .post('/', requireAdmin, validate({ body: schema.createResultBody }), results.create)
  .get('/:companyId', validate({ params: companyIdParams }), results.get)
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.updateResultBody }), results.update)
  .put('/:id/verify', requireAdmin, validate({ params: idParams }), results.verify)
  .put('/:id/publish', requireAdmin, validate({ params: idParams }), results.publish)
  .put('/:id/unpublish', requireAdmin, validate({ params: idParams, body: schema.unpublishBody }), results.unpublish);

export const offerRoutes = Router()
  .get('/mine', offers.listOwn)
  .put('/mine/:id', validate({ params: idParams, body: schema.replyOfferBody }), offers.reply)
  .get('/', requireAdmin, validate({ query: schema.listOffersQuery }), offers.list)
  .post('/', requireAdmin, validate({ body: schema.createOfferBody }), offers.create)
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.updateOfferBody }), offers.update)
  .delete('/:id', requireAdmin, validate({ params: idParams }), offers.remove);
