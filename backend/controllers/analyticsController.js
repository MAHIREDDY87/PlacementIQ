import * as analytics from '../services/analyticsService.js';
import { exportCsv } from '../services/exportService.js';

export const dashboard = async (req, res) => res.json(await analytics.dashboard(req.valid.query.placementYear));
export const roles = async (req, res) => res.json(await analytics.roleAnalytics(req.valid.query));
export const roleCompanies = async (req, res) =>
  res.json(await analytics.companiesForRole(req.valid.params.roleId, req.valid.query));
export const monthlyVisits = async (req, res) =>
  res.json({ items: await analytics.monthlyVisits(req.valid.query.placementYear) });
export const placementYears = async (req, res) => res.json({ items: await analytics.placementYears() });
export const overall = async (req, res) => res.json(await analytics.overallPlacement(req.valid.query.placementYear));
export const departments = async (req, res) =>
  res.json({ items: await analytics.departmentAnalytics(req.valid.query.placementYear) });
export const companyResults = async (req, res) =>
  res.json({ items: await analytics.companyResults(req.valid.query.placementYear) });

export async function download(req, res) {
  const { type } = req.valid.params;
  const csv = await exportCsv(type, req.valid.query, req.user);
  const suffix = req.valid.query.placementYear ? `-${req.valid.query.placementYear}` : '';
  res.attachment(`placementiq-${type}${suffix}.csv`).type('text/csv').send(csv);
}
