import { COMPANY_TYPES, DEPARTMENTS, JOB_TYPES, RECRUITMENT_STATUSES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { Company, CompanyRole, Role } from '../models/index.js';
import { badRequest } from '../utils/AppError.js';
import { normalize } from '../utils/text.js';
import { createAssociationIn, createCompanyIn, updateAssociationIn, updateCompanyIn } from './companyService.js';
import { createRoleIn } from './roleService.js';

const match = (options, value) => options.find((o) => normalize(o) === normalize(value));

/** Reads 2026-12-05 and the Indian forms 05/12/2026 and 05-12-2026. Anything else is refused, not guessed. */
export function parseDate(value) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const indian = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  const [y, m, d] = iso ? iso.slice(1).map(Number) : indian ? indian.slice(1).map(Number).reverse() : [];
  const date = new Date(Date.UTC(y, m - 1, d));
  return y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

// Short forms with one clear meaning. Anything else has to be the full department name.
const SHORT_FORMS = {
  cse: 'Computer Science and Engineering', cs: 'Computer Science and Engineering', 'computer science': 'Computer Science and Engineering',
  ece: 'Electronics and Communication Engineering', ee: 'Electrical Engineering', eee: 'Electrical and Electronics Engineering',
  it: 'Information Technology', me: 'Mechanical Engineering', mech: 'Mechanical Engineering', ce: 'Civil Engineering', civil: 'Civil Engineering',
  che: 'Chemical Engineering', chemical: 'Chemical Engineering', mnc: 'Mathematics and Computing',
};
/** Departments separated by commas, semicolons or slashes. "All" is an empty list. */
function readBranches(value) {
  if (['all', 'all departments', 'all branches'].includes(normalize(value))) return { list: [] };
  const names = value.split(/[,;/|\n]+/).map((v) => v.trim()).filter(Boolean);
  const list = names.map((v) => match(DEPARTMENTS, v) ?? SHORT_FORMS[normalize(v)]);
  return { list: [...new Set(list)], unknown: names.find((_, i) => !list[i]) };
}

/** The opening's details in a row. Blank cells are left out, so they never erase what is saved. */
function readDetails(row, fail) {
  const details = {};
  const numberIn = (field, value, max, message) => {
    if (!value) return;
    const n = Number(value);
    if (Number.isNaN(n) || n < 0 || n > max) fail(`"${value}" is not ${message}`);
    else details[field] = n;
  };
  numberIn('package', row.package, 1000, 'a package in LPA, such as 18.5');
  numberIn('minimumCGPA', row.cgpa, 10, 'a CGPA out of 10');
  numberIn('minimumTenth', row.tenth, 100, 'a Class 10 percentage');
  numberIn('minimumTwelfth', row.twelfth, 100, 'a Class 12 percentage');
  numberIn('activeBacklogsAllowed', row.backlogs, 100, 'a number of backlogs');
  if (details.activeBacklogsAllowed % 1) fail('backlogs must be a whole number');
  if (row.branches) {
    const { list, unknown } = readBranches(row.branches);
    if (unknown) fail(`"${unknown}" is not a department. Use its full name, or All`);
    else details.eligibleBranches = list;
  }
  if (row.deadline) {
    details.applicationDeadline = parseDate(row.deadline);
    if (!details.applicationDeadline) fail(`"${row.deadline}" is not a date like 05/12/2026`);
  }
  if (row.jobType) {
    details.jobType = match(JOB_TYPES, row.jobType);
    if (!details.jobType) fail(`"${row.jobType}" is not a job type. Use ${JOB_TYPES.join(', ')}`);
  }
  if (row.skills) details.requiredSkills = row.skills.split(/[,;|]+/).map((v) => v.trim().slice(0, 100)).filter(Boolean).slice(0, 50);
  if (row.description) details.description = row.description;
  return details;
}

const same = (a, b) => (Array.isArray(b) ? JSON.stringify([...(a ?? [])]) === JSON.stringify(b) : String(a) === String(b));

/**
 * Adds companies and their openings from a sheet, one opening per row. Companies already listed
 * for the season get their status, date, opening details and any new openings, so an updated sheet can be imported
 * again. Either every row is saved or none is.
 */
export async function importCompanies({ placementYear, rows, sourceType = 'Imported sheet', sourceName = '', sourceUrl = '', verification = 'Pending verification' }, actor) {
  const source = { sourceType, sourceName, sourceUrl, verification };
  // An unchecked sheet does not undo an earlier check. Changing the name or visit date still does.
  const { verification: checked, ...origin } = source;
  const updatedSource = checked === 'Verified' ? source : origin;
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
    const titleKey = normalize(title);
    if (!titleKey) return fail(`"${title}" is not a job title`);
    const role = roleFor(row.role || row.jobTitle);
    // A new title from the company becomes a role of its own. A role named on purpose has to exist.
    if (!role && row.role) return fail(`"${row.role}" is not in Role Names. Correct it, or leave the Role column empty to use the job title`);
    if (!role && title.length > 100) return fail('the job title is too long. Keep it to 100 characters, or name a role in the Role column');
    return entry.jobs.push({ title, titleKey, roleId: role && String(role._id), named: Boolean(row.role), details: readDetails(row, fail) });
  });

  const existing = await Company.find({ placementYear, normalizedName: { $in: [...companies.keys()] } }).lean();
  const known = new Map(existing.map((c) => [c.normalizedName, c]));
  companies.forEach((entry, key) => {
    if (!known.has(key) && !entry.dateGiven) problems.push({ field: 'rows', message: `Row ${entry.line}: ${entry.name} needs a visit date` });
  });
  if (problems.length) throw badRequest('Nothing was imported. Fix these rows and try again.', problems.slice(0, 50));

  return withTransaction(async (session) => {
    const summary = { created: 0, updated: 0, openings: 0, openingsUpdated: 0 };
    const added = new Map();
    for (const [key, { name, jobs, line, dateGiven, ...details }] of companies) {
      const current = known.get(key);
      let companyId = current?._id;
      if (!current) {
        companyId = (await createCompanyIn({ companyType: 'Other', ...details, ...source, name, placementYear }, actor, session))._id;
        summary.created += 1;
      } else if (Object.entries(details).some(([k, v]) => String(current[k]) !== String(v))) {
        await updateCompanyIn(companyId, { ...details, ...updatedSource }, actor, session);
        summary.updated += 1;
      }
      for (const job of jobs) {
        const listed = await CompanyRole.findOne({ companyId, normalizedJobTitle: job.titleKey, ...(job.named && { roleId: job.roleId }) }).session(session);
        if (listed) {
          if (Object.entries(job.details).some(([k, v]) => !same(listed[k], v))) {
            await updateAssociationIn(listed._id, job.details, actor, session);
            summary.openingsUpdated += 1;
          }
          continue;
        }
        const roleId = job.roleId ?? added.get(job.titleKey) ?? String((await createRoleIn({ roleName: job.title, category: 'Other' }, actor, session))._id);
        if (!job.roleId) added.set(job.titleKey, roleId);
        await createAssociationIn({ ...job.details, originalJobTitle: job.title, roleId, companyId }, actor, session);
        summary.openings += 1;
      }
    }
    return summary;
  });
}
