import { StudentOffer } from '../models/index.js';
import { ROLES } from '../config/constants.js';
import { forbidden } from '../utils/AppError.js';
import { toCsv } from '../utils/csv.js';
import { companyResults, departmentAnalytics, isActiveDepartment, overallPlacement, placementYears, roleAnalytics } from './analyticsService.js';
import { listCompanies } from './companyService.js';

const col = (header, value) => ({ header, value: typeof value === 'string' ? (row) => row[value] : value });
const UNAVAILABLE = 'Unavailable';
const orUnavailable = (field) => (row) => row[field] ?? UNAVAILABLE;

async function allCompanies(filters, admin) {
  const rows = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const result = await listCompanies({ sort: 'name', ...filters, page, limit: 100 }, { admin });
    rows.push(...result.items);
    pages = result.pagination.pages;
  }
  return rows;
}

const exporters = {
  async companies(query, admin) {
    return toCsv(
      [
        col('Company', 'name'), col('Season', 'placementYear'), col('Type', 'companyType'), col('Visit date', 'visitDate'),
        col('Drive type', 'driveType'), col('Location', 'location'), col('Status', 'recruitmentStatus'),
        col('Roles offered', 'rolesOffered'), col('Roles', (r) => r.roles.map((x) => x.name).join('; ')), col('Website', 'website'),
      ],
      await allCompanies(query, admin),
    );
  },
  async roles(query) {
    const { rows } = await roleAnalytics(query);
    return toCsv(
      [
        col({ category: 'Standardized category', title: 'Job title' }[query.groupBy] ?? 'Role', 'name'), col('Category', 'category'),
        col('Unique companies', 'uniqueCompanies'), col('Total associations', 'totalAssociations'),
        col('Titles used', (r) => r.titles.join('; ')), col('Companies', (r) => r.companies.join('; ')),
      ],
      rows,
    );
  },
  async 'company-results'({ placementYear }) {
    // One row per role; company totals repeat and are labelled as such.
    const rows = (await companyResults(placementYear)).flatMap((r) => r.roleResults.map((role) => ({ ...r, role })));
    return toCsv(
      [
        col('Company', (r) => r.company.name), col('Season', 'placementYear'), col('Role', (r) => r.role.roleName),
        col('Selected for role', (r) => r.role.selectedCount), col('Role package (LPA)', (r) => r.role.package),
        col('Role highest (LPA)', (r) => r.role.highestPackage), col('Role average (LPA)', (r) => r.role.averagePackage),
        col('Company total registered', 'totalRegistered'), col('Company total participated', 'totalParticipated'),
        col('Company total selected', 'totalSelected'), col('Company highest (LPA)', 'highestPackage'),
        col('Company average (LPA)', 'averagePackage'), col('Published on', 'resultsPublishedAt'),
      ],
      rows,
    );
  },
  async overall({ placementYear }) {
    const o = await overallPlacement(placementYear);
    const rows = [
      ['Season', placementYear ?? 'All seasons'],
      ['Unique companies visited', o.companiesVisited],
      ['Companies coming', o.companiesUpcoming],
      ['Companies completed hiring', o.companiesCompleted],
      ['Companies with results pending', o.companiesPending],
      ['Eligible students', o.eligibleStudents],
      ['Unique students placed', o.uniqueStudentsPlaced],
      ['Students joined', o.studentsJoined],
      ['Students not yet placed', o.studentsNotPlaced],
      ['Students with multiple offers', o.studentsWithMultipleOffers],
      ['Total verified offers (excluding withdrawn)', o.totalOffers],
      ['Accepted offers', o.acceptedOffers],
      ['Declined offers', o.declinedOffers],
      ['Withdrawn offers', o.withdrawnOffers],
      ['Placement percentage', o.placementPercentage],
      ['Highest package (LPA)', o.highestPackage],
      ['Average package, offer level (LPA)', o.averagePackage],
      ['Median package, offer level (LPA)', o.medianPackage],
      ['Average package, best offer per student (LPA)', o.salary.studentLevel.average],
      ['Median package, best offer per student (LPA)', o.salary.studentLevel.median],
      ['Company-reported selections (not unique students)', o.companyReported.selected],
    ];
    return toCsv([col('Metric', (r) => r[0]), col('Value', (r) => r[1] ?? UNAVAILABLE)], rows);
  },
  async departments({ placementYear }) {
    return toCsv(
      [
        col('Department', 'department'), col('Eligible students', orUnavailable('eligibleStudents')),
        col('Unique students placed', 'uniqueStudentsPlaced'), col('Placement percentage', orUnavailable('placementPercentage')),
        col('Total offers', 'totalOffers'), col('Average package (LPA)', orUnavailable('averagePackage')),
        col('Highest package (LPA)', orUnavailable('highestPackage')), col('Companies with eligible roles', 'companiesEligible'),
      ],
      (await departmentAnalytics(placementYear)).filter(isActiveDepartment),
    );
  },
  async history() {
    return toCsv(
      [
        col('Season', 'season'), col('Companies visited', 'companiesVisited'), col('Companies completed', 'companiesCompleted'),
        col('Unique job roles', 'rolesOffered'), col('Unique students placed', 'uniqueStudentsPlaced'), col('Total offers', 'totalOffers'),
        col('Placement percentage', orUnavailable('placementPercentage')), col('Highest package (LPA)', orUnavailable('highestPackage')),
        col('Average package (LPA)', orUnavailable('averagePackage')), col('Median package (LPA)', orUnavailable('medianPackage')),
      ],
      await placementYears(),
    );
  },
  async offers({ placementYear }) {
    const offers = await StudentOffer.find(placementYear ? { placementYear } : {})
      .populate('studentId', 'name email department')
      .populate('companyId', 'name')
      .populate('roleId', 'roleName')
      .sort({ placementYear: -1, selectionDate: -1 })
      .lean();
    return toCsv(
      [
        col('Student', (o) => o.studentId?.name), col('Email', (o) => o.studentId?.email), col('Department', (o) => o.studentId?.department),
        col('Company', (o) => o.companyId?.name), col('Role', (o) => o.roleId?.roleName), col('Season', 'placementYear'),
        col('Offer status', 'offerStatus'), col('Package (LPA)', 'package'), col('Selection date', 'selectionDate'),
        col('Verification', 'verificationStatus'),
      ],
      offers,
    );
  },
};

const ADMIN_ONLY = ['offers'];

export async function exportCsv(type, query, user) {
  const admin = user.role === ROLES.ADMIN;
  if (ADMIN_ONLY.includes(type) && !admin) throw forbidden('This export contains student information');
  return exporters[type](query, admin);
}
