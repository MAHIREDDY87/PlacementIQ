import { z } from 'zod';
import { department, objectId, season } from './common.js';

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');

export const roleAnalyticsQuery = z.object({
  placementYear: season.optional(),
  department: department.optional(),
  groupBy: z.enum(['title', 'role', 'category']).default('role'),
  search: z.string().trim().max(100).optional(),
  sort: z
    .enum(['name', '-name', 'uniqueCompanies', '-uniqueCompanies', 'totalAssociations', '-totalAssociations'])
    .default('-uniqueCompanies'),
});
export const roleCompaniesQuery = z.object({
  placementYear: season.optional(),
  department: department.optional(),
  includeCategory: flag,
});
export const roleIdParams = z.object({ roleId: objectId });

export const EXPORT_TYPES = ['companies', 'roles', 'company-results', 'overall', 'departments', 'history', 'offers'];
export const exportParams = z.object({ type: z.enum(EXPORT_TYPES) });
