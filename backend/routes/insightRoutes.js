import { Router } from 'express';
import { isAdmin, requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as insights from '../services/insightsService.js';
import * as schema from '../validators/insightsValidators.js';

/** Reads for everybody in the college. Admins also see packages of very small groups. */
const read = (query, service) => [validate({ query }), async (req, res) => res.json(await service(req.valid.query, { admin: isAdmin(req) }))];

export const insightRoutes = Router()
  .get('/monthly', ...read(schema.monthlyQuery, insights.monthly))
  .get('/month', ...read(schema.monthDetailQuery, insights.monthDetail))
  .get('/compare', ...read(schema.compareQuery, insights.compare))
  .get('/categories', ...read(schema.anySeasonQuery, insights.categories))
  .get('/opportunity', ...read(schema.seasonOnlyQuery, insights.opportunity))
  .get('/progress', ...read(schema.progressQuery, insights.progress))
  .get('/same-period', ...read(schema.samePeriodQuery, insights.samePeriod))
  .get('/timeline', ...read(schema.seasonOnlyQuery, insights.timeline))
  .get('/records', ...read(schema.recordsQuery, insights.records))
  .get('/grouping', async (req, res) => res.json(await insights.getGrouping()))
  .put('/grouping', requireAdmin, validate({ body: schema.groupingBody }), async (req, res) => res.json(await insights.saveGrouping(req.valid.body, req.user)))
  .post('/close', requireAdmin, validate({ body: schema.closeBody }), async (req, res) => res.status(201).json(await insights.closeMonths(req.valid.body, req.user)));
