import { Router } from 'express';
import * as controller from '../controllers/analyticsController.js';
import { validate } from '../middleware/validate.js';
import * as schema from '../validators/analyticsValidators.js';
import { seasonQuery } from '../validators/common.js';
import { listCompaniesQuery } from '../validators/companyValidators.js';

const bySeason = validate({ query: seasonQuery });

export const analyticsRoutes = Router()
  .get('/dashboard', bySeason, controller.dashboard)
  .get('/roles', validate({ query: schema.roleAnalyticsQuery }), controller.roles)
  .get('/roles/:roleId/companies', validate({ params: schema.roleIdParams, query: schema.roleCompaniesQuery }), controller.roleCompanies)
  .get('/monthly-visits', bySeason, controller.monthlyVisits)
  .get('/placement-years', controller.placementYears)
  .get('/overall-placement', bySeason, controller.overall)
  .get('/department-wise', bySeason, controller.departments)
  .get('/company-results', bySeason, controller.companyResults);

// Exports take the same filters as the page they belong to.
const EXPORT_QUERIES = { companies: listCompaniesQuery, roles: schema.roleAnalyticsQuery };
export const exportRoutes = Router().get(
  '/:type',
  validate({ params: schema.exportParams }),
  (req, res, next) => {
    const { params } = req.valid;
    validate({ query: EXPORT_QUERIES[params.type] ?? seasonQuery })(req, res, () => {
      req.valid.params = params;
      next();
    });
  },
  controller.download,
);
