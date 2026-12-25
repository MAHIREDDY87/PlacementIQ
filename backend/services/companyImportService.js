import { COMPANY_TYPES, RECRUITMENT_STATUSES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { Company, CompanyRole, Role } from '../models/index.js';
import { badRequest } from '../utils/AppError.js';
import { normalize } from '../utils/text.js';
import { createAssociationIn, createCompanyIn, updateCompanyIn } from './companyService.js';

const match = (options, value) => options.find((o) => normalize(o) === normalize(value));

/** Reads 2026-12-05 and the Indian forms 05/12/2026 and 05-12-2026. Anything else is refused, not guessed. */
export function parseDate(value) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const indian = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  const [y, m, d] = iso ? iso.slice(1).map(Number) : indian ? indian.slice(1).map(Number).reverse() : [];
  const date = new Date(Date.UTC(y, m - 1, d));
  return y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

/**
 * Adds companies and their openings from a sheet, one opening per row. Companies already listed
 * for the season get their status, date and any new openings, so an updated sheet can be imported
 * again. Either every row is saved or none is.
 */
export async function importCompanies({ placementYear, rows }, actor) {
  const roles = await Role.find().select('normalizedName normalizedAliases').lean();
  const roleFor = (title) => roles.find((r) => r.normalizedName === normalize(title) || r.normalizedAliases.includes(normalize(title)));
  const problems = [];
  const companies = new Map();

  rows.forEach((row, index) => {
    const fail = (message) => problems.push({ field: `rows.${index}`, message: `Row ${row.line}: ${message}` });
    const key = normalize(row.company);
    if (!key) return fail('the company name is missing');
    const entry = companies.get(key) ?? { name: row.company, jobs: [], line: row.line };
    companies.set(key, entry);

    if (row.visitDate) {
      entry.dateGiven = true;
      const date = parseDate(row.visitDate);
      if (!date) fail(`"${row.visitDate}" is not a date like 05/12/2026`);
      else entry.visitDate ??= date;
    }
    if (row.status) {
      const status = match(RECRUITMENT_STATUSES, row.status);
      if (!status) fail(`"${row.status}" is not a status. Use ${RECRUITMENT_STATUSES.join(', ')}`);
      else if (status === 'Completed') fail('a company becomes Completed when its results are published. Use Results Pending');
      else entry.recruitmentStatus ??= status;
    }
    if (row.companyType) {
      const type = match(COMPANY_TYPES, row.companyType);
      if (!type) fail(`"${row.companyType}" is not a company type. Use ${COMPANY_TYPES.join(', ')}`);
      else entry.companyType ??= type;
    }
    if (row.location) entry.location ??= row.location;

    const title = row.jobTitle || row.role;
    if (!title) return undefined;
    const role = roleFor(row.role || row.jobTitle);
    if (!role) return fail(`"${row.role || row.jobTitle}" is not in Job Roles. Add it there, or name the matching role in the Role column`);
    const pkg = row.package ? Number(row.package) : null;
    if (Number.isNaN(pkg) || pkg < 0 || pkg > 1000) return fail(`"${row.package}" is not a package in LPA, such as 18.5`);
    return entry.jobs.push({ roleId: String(role._id), originalJobTitle: title, package: pkg });
  });

  const existing = await Company.find({ placementYear, normalizedName: { $in: [...companies.keys()] } }).lean();
  const known = new Map(existing.map((c) => [c.normalizedName, c]));
  companies.forEach((entry, key) => {
    if (!known.has(key) && !entry.dateGiven) problems.push({ field: 'rows', message: `Row ${entry.line}: ${entry.name} needs a visit date` });
  });
  if (problems.length) throw badRequest('Nothing was imported. Fix these rows and try again.', problems.slice(0, 50));

  return withTransaction(async (session) => {
    const summary = { created: 0, updated: 0, openings: 0 };
    for (const [key, { name, jobs, line, dateGiven, ...details }] of companies) {
      const current = known.get(key);
      let companyId = current?._id;
      if (!current) {
        companyId = (await createCompanyIn({ companyType: 'Other', ...details, name, placementYear }, actor, session))._id;
        summary.created += 1;
      } else if (Object.entries(details).some(([k, v]) => String(current[k]) !== String(v))) {
        await updateCompanyIn(companyId, details, actor, session);
        summary.updated += 1;
      }
      for (const job of jobs) {
        const listed = await CompanyRole.exists({ companyId, roleId: job.roleId, normalizedJobTitle: normalize(job.originalJobTitle) }).session(session);
        if (listed) continue;
        await createAssociationIn({ ...job, companyId }, actor, session);
        summary.openings += 1;
      }
    }
    return summary;
  });
}
