import mongoose from 'mongoose';
import {
  COUNTED_OFFER_STATUSES, DEPARTMENTS, HIRING_STATUSES, RECRUITMENT_STATUSES, VISITED_STATUSES,
} from '../config/constants.js';
import { Company, CompanyRole, PlacementResult, PlacementSeason, Role, StudentOffer } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
import { percentage, salaryStats } from '../utils/stats.js';
import { normalize } from '../utils/text.js';

/*
 * Metric definitions (also listed in the README):
 * - unique companies  distinct employers by normalizedName. Across all seasons an employer counts
 *                     once here and once per season in `companySeasons`.
 * - visited           drives in VISITED_STATUSES. The visit date alone never decides this.
 * - associations      CompanyRole records of drives that were not cancelled.
 * - offers            verified StudentOffer records that were not withdrawn.
 * - students placed   distinct students with at least one such offer.
 * - students joined   distinct students whose offer is marked Joined (onboarded).
 * - salary figures    offer-level unless a field name says otherwise.
 */

const seasonFilter = (placementYear) => (placementYear ? { placementYear } : {});
const allVerifiedOffers = (placementYear) => ({ ...seasonFilter(placementYear), verificationStatus: 'Verified' });
const verifiedOffers = (placementYear) => ({
  ...allVerifiedOffers(placementYear),
  offerStatus: { $in: COUNTED_OFFER_STATUSES },
});
const distinctCount = (values) => new Set(values.map(String)).size;

// Eligible students

/**
 * Returns { byDepartment: Map, total, missing }. A department without a count is treated as not
 * taking part, unless one of its students was placed. Then the count is missing, and no total is
 * given, because a partial sum would inflate the placement percentage.
 */
export async function loadEligible(placementYear) {
  const [seasons, placed] = await Promise.all([
    PlacementSeason.find(placementYear ? { name: placementYear } : {}).lean(),
    StudentOffer.aggregate([
      { $match: verifiedOffers(placementYear) },
      { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
      { $group: { _id: { season: '$placementYear', department: { $ifNull: [{ $first: '$student.department' }, 'Other'] } } } },
    ]),
  ]);
  const counts = new Map();
  const missing = new Set();
  let unrecordedSeason = false;
  seasons.forEach((season) => {
    const recorded = new Map(season.eligibleStudents.map((e) => [e.department, e.count]));
    const withPlacements = placed.filter((p) => p._id.season === season.name).map((p) => p._id.department);
    recorded.forEach((count, department) => counts.set(department, (counts.get(department) ?? 0) + count));
    withPlacements.filter((d) => !recorded.has(d)).forEach((d) => missing.add(d));
    // Across all seasons, one that has neither counts nor placements is not relevant yet.
    if (!recorded.size && (placementYear || withPlacements.length)) unrecordedSeason = true;
  });
  const complete = counts.size > 0 && !missing.size && !unrecordedSeason;
  return {
    byDepartment: new Map(DEPARTMENTS.map((d) => [d, missing.has(d) ? null : (counts.get(d) ?? null)])),
    total: complete ? [...counts.values()].reduce((a, b) => a + b, 0) : null,
  };
}

// Offers

const isCounted = (offer) => COUNTED_OFFER_STATUSES.includes(offer.offerStatus);

/** Takes every verified offer. Withdrawn ones are reported but left out of all other figures. */
function summarizeOffers(verified, eligible) {
  const offers = verified.filter(isCounted);
  const best = new Map();
  const perStudent = new Map();
  offers.forEach((o) => {
    const id = String(o.studentId);
    best.set(id, Math.max(best.get(id) ?? 0, o.package));
    perStudent.set(id, (perStudent.get(id) ?? 0) + 1);
  });
  // All-time percentages compare student-seasons with student-seasons. In one season this is
  // simply the number of students placed.
  const placedStudentSeasons = distinctCount(offers.map((o) => `${o.studentId}|${o.placementYear}`));
  const withStatus = (...statuses) => offers.filter((o) => statuses.includes(o.offerStatus));
  const placementPercentage = percentage(placedStudentSeasons, eligible);

  let placementNote = null;
  if (eligible === null) placementNote = 'Eligible student counts have not been fully recorded';
  else if (placementPercentage === null) placementNote = 'Recorded eligible student counts are lower than the number placed';

  return {
    totalOffers: offers.length,
    uniqueStudentsPlaced: best.size,
    studentsWithMultipleOffers: [...perStudent.values()].filter((n) => n > 1).length,
    // Someone who joined had accepted first.
    acceptedOffers: withStatus('Accepted', 'Joined').length,
    studentsJoined: distinctCount(withStatus('Joined').map((o) => o.studentId)),
    declinedOffers: withStatus('Declined').length,
    withdrawnOffers: verified.filter((o) => o.offerStatus === 'Withdrawn').length,
    eligibleStudents: eligible,
    studentsNotPlaced: placementPercentage === null ? null : eligible - placedStudentSeasons,
    placementPercentage,
    placementNote,
    salary: {
      offerLevel: salaryStats(offers.map((o) => o.package)),
      studentLevel: salaryStats([...best.values()]),
    },
  };
}

const loadOffers = (placementYear) =>
  StudentOffer.find(allVerifiedOffers(placementYear))
    .select('studentId roleId package offerStatus placementYear')
    .lean();

// Companies

async function companyCounts(placementYear) {
  const companies = await Company.find(seasonFilter(placementYear)).select('normalizedName recruitmentStatus').lean();
  const unique = (statuses) =>
    distinctCount(companies.filter((c) => statuses.includes(c.recruitmentStatus)).map((c) => c.normalizedName));
  return {
    totalDrives: companies.length,
    companiesVisited: unique(VISITED_STATUSES),
    companySeasons: companies.filter((c) => VISITED_STATUSES.includes(c.recruitmentStatus)).length,
    companiesUpcoming: unique(['Upcoming']),
    companiesHiring: unique(HIRING_STATUSES),
    companiesPending: unique(['Results Pending']),
    companiesCompleted: unique(['Completed']),
    statusDistribution: RECRUITMENT_STATUSES.map((status) => ({
      status,
      count: companies.filter((c) => c.recruitmentStatus === status).length,
    })),
  };
}

export async function overallPlacement(placementYear) {
  const [companies, offers, eligible, reported] = await Promise.all([
    companyCounts(placementYear),
    loadOffers(placementYear),
    loadEligible(placementYear),
    PlacementResult.find({ ...seasonFilter(placementYear), status: 'Published' })
      .select('totalRegistered totalParticipated totalSelected highestPackage')
      .lean(),
  ]);
  const students = summarizeOffers(offers, eligible.total);
  const sum = (field) => {
    const values = reported.map((r) => r[field]).filter((v) => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) : null;
  };
  const reportedHighest = reported.map((r) => r.highestPackage).filter((v) => v !== null);
  const highest = [students.salary.offerLevel.highest, ...reportedHighest].filter((v) => v !== null);
  return {
    placementYear: placementYear ?? null,
    ...companies,
    ...students,
    highestPackage: highest.length ? Math.max(...highest) : null,
    averagePackage: students.salary.offerLevel.average,
    medianPackage: students.salary.offerLevel.median,
    // Sums over companies. A student selected twice is in here twice, so it is kept apart.
    companyReported: {
      companies: reported.length,
      registered: sum('totalRegistered'),
      participated: sum('totalParticipated'),
      selected: sum('totalSelected'),
    },
  };
}

// Roles

const eligibleBranchFilter = (department) =>
  department ? [{ $match: { $or: [{ eligibleBranches: { $size: 0 } }, { eligibleBranches: department }] } }] : [];

/** Associations of non-cancelled drives joined with their company, after all filters. */
const associationPipeline = ({ placementYear, department, roleIds }) => [
  ...(roleIds ? [{ $match: { roleId: { $in: roleIds } } }] : []),
  ...eligibleBranchFilter(department),
  { $lookup: { from: 'companies', localField: 'companyId', foreignField: '_id', as: 'company' } },
  { $unwind: '$company' },
  { $match: { 'company.recruitmentStatus': { $ne: 'Cancelled' }, ...(placementYear && { 'company.placementYear': placementYear }) } },
];

/**
 * Roles companies brought to campus, by the title they used, the standardized role or its category.
 * Roles nobody offered are left out.
 */
export async function roleAnalytics({ placementYear, department, groupBy = 'role', search, sort = '-uniqueCompanies' }) {
  const [roles, associations] = await Promise.all([
    Role.find().lean(),
    CompanyRole.aggregate([
      ...associationPipeline({ placementYear, department }),
      { $project: { roleId: 1, companyId: 1, originalJobTitle: 1, normalizedJobTitle: 1, key: '$company.normalizedName', name: '$company.name' } },
    ]),
  ]);

  const groups = new Map();
  if (groupBy === 'title') {
    associations.forEach((a) => {
      const role = roles.find((r) => r._id.equals(a.roleId));
      if (!groups.has(a.normalizedJobTitle)) {
        groups.set(a.normalizedJobTitle, { key: a.normalizedJobTitle, roleId: a.roleId, name: a.originalJobTitle, category: role?.category ?? '', roleNames: [role?.roleName ?? ''], aliases: [], roleIds: new Set() });
      }
    });
  } else roles.forEach((role) => {
    const key = groupBy === 'category' ? role.category : String(role._id);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        roleId: role._id,
        name: groupBy === 'category' ? role.category : role.roleName,
        category: role.category,
        roleNames: [],
        aliases: [],
        roleIds: new Set(),
      });
    }
    const group = groups.get(key);
    group.roleNames.push(role.roleName);
    group.aliases.push(...role.aliases);
    group.roleIds.add(String(role._id));
  });

  let rows = [...groups.values()].map(({ roleIds, ...group }) => {
    const own = associations.filter((a) => (groupBy === 'title' ? a.normalizedJobTitle === group.key : roleIds.has(String(a.roleId))));
    const employers = new Map(own.map((a) => [a.key, a.name]));
    return {
      ...group,
      uniqueCompanies: employers.size,
      companySeasons: distinctCount(own.map((a) => a.companyId)),
      totalAssociations: own.length,
      companies: [...employers.values()].sort((a, b) => a.localeCompare(b)),
      titles: [...new Map(own.map((a) => [a.normalizedJobTitle, a.originalJobTitle])).values()].sort((a, b) => a.localeCompare(b)),
    };
  }).filter((r) => r.totalAssociations > 0);

  if (search) {
    const term = normalize(search);
    rows = rows.filter((r) =>
      [r.name, r.category, ...r.roleNames, ...r.aliases, ...r.titles].some((text) => normalize(text).includes(term)));
  }
  const field = sort.replace('-', '');
  const direction = sort.startsWith('-') ? -1 : 1;
  rows.sort((a, b) => {
    const order = field === 'name' ? a.name.localeCompare(b.name) : a[field] - b[field];
    return order * direction || a.name.localeCompare(b.name);
  });

  return {
    rows,
    totals: {
      rolesOffered: rows.length,
      associations: rows.reduce((n, r) => n + r.totalAssociations, 0),
    },
  };
}

export async function companiesForRole(roleId, { placementYear, department, includeCategory }) {
  const role = await Role.findById(roleId).select('roleName category aliases description requiredSkills').lean();
  if (!role) throw notFound('Role');
  const roleIds = includeCategory
    ? await Role.distinct('_id', { category: role.category })
    : [new mongoose.Types.ObjectId(roleId)];
  const associations = await CompanyRole.aggregate([
    ...associationPipeline({ placementYear, department, roleIds }),
    { $lookup: { from: 'roles', localField: 'roleId', foreignField: '_id', as: 'role' } },
    { $sort: { 'company.placementYear': -1, 'company.normalizedName': 1, originalJobTitle: 1 } },
  ]);
  const companies = new Map();
  associations.forEach((a) => {
    const key = String(a.companyId);
    if (!companies.has(key)) {
      const { name, logo, companyType, placementYear: year, visitDate, recruitmentStatus } = a.company;
      companies.set(key, { id: a.companyId, name, logo, companyType, placementYear: year, visitDate, recruitmentStatus, jobs: [] });
    }
    companies.get(key).jobs.push({
      id: a._id,
      roleName: a.role[0]?.roleName,
      originalJobTitle: a.originalJobTitle,
      package: a.package,
      minimumCGPA: a.minimumCGPA,
      eligibleBranches: a.eligibleBranches,
    });
  });
  return {
    role,
    uniqueCompanies: distinctCount(associations.map((a) => a.company.normalizedName)),
    totalAssociations: associations.length,
    companies: [...companies.values()],
  };
}

/** Verified offers per role, largest first. */
async function offersByRole(placementYear) {
  return StudentOffer.aggregate([
    { $match: verifiedOffers(placementYear) },
    { $group: { _id: '$roleId', offers: { $sum: 1 }, students: { $addToSet: '$studentId' } } },
    { $lookup: { from: 'roles', localField: '_id', foreignField: '_id', as: 'role' } },
    { $project: { _id: 0, roleId: '$_id', role: { $first: '$role.roleName' }, offers: 1, students: { $size: '$students' } } },
    { $sort: { offers: -1, role: 1 } },
  ]);
}

// Time

/** Unique visiting companies per calendar month, with empty months in between filled as zero. */
export async function monthlyVisits(placementYear) {
  const rows = await Company.aggregate([
    { $match: { ...seasonFilter(placementYear), recruitmentStatus: { $in: VISITED_STATUSES } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$visitDate' } }, names: { $addToSet: '$normalizedName' } } },
    { $sort: { _id: 1 } },
  ]);
  if (!rows.length) return [];
  const counts = new Map(rows.map((r) => [r._id, r.names.length]));
  const months = [];
  let [year, month] = rows[0]._id.split('-').map(Number);
  const last = rows.at(-1)._id;
  for (let i = 0; i < 240; i += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    months.push({ month: key, companies: counts.get(key) ?? 0 });
    if (key === last) break;
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
  }
  return months;
}

// Departments

/** Departments that take part: they have an eligible count or a verified offer. */
export const isActiveDepartment = (d) => d.eligibleStudents !== null || d.totalOffers > 0;

export async function departmentAnalytics(placementYear) {
  const [offers, eligible, associations] = await Promise.all([
    StudentOffer.aggregate([
      { $match: allVerifiedOffers(placementYear) },
      { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
      { $lookup: { from: 'roles', localField: 'roleId', foreignField: '_id', as: 'role' } },
      {
        $project: {
          studentId: 1, package: 1, offerStatus: 1, placementYear: 1,
          department: { $ifNull: [{ $first: '$student.department' }, 'Other'] },
          role: { $first: '$role.roleName' },
        },
      },
    ]),
    loadEligible(placementYear),
    CompanyRole.aggregate([
      ...associationPipeline({ placementYear }),
      { $project: { eligibleBranches: 1, key: '$company.normalizedName' } },
    ]),
  ]);

  return DEPARTMENTS.map((department) => {
    const own = offers.filter((o) => o.department === department);
    const roles = new Map();
    own.filter(isCounted).forEach((o) => roles.set(o.role, (roles.get(o.role) ?? 0) + 1));
    const open = associations.filter((a) => !a.eligibleBranches.length || a.eligibleBranches.includes(department));
    const { salary, ...summary } = summarizeOffers(own, eligible.byDepartment.get(department));
    return {
      department,
      ...summary,
      averagePackage: salary.offerLevel.average,
      medianPackage: salary.offerLevel.median,
      highestPackage: salary.offerLevel.highest,
      companiesEligible: distinctCount(open.map((a) => a.key)),
      roleDistribution: [...roles].map(([role, count]) => ({ role, offers: count })).sort((a, b) => b.offers - a.offers || a.role.localeCompare(b.role)),
    };
  });
}

// Published company results

export async function companyResults(placementYear) {
  const results = await PlacementResult.find({ ...seasonFilter(placementYear), status: 'Published' })
    .select('-__v -verifiedBy')
    .populate('companyId', 'name logo companyType placementYear')
    .populate('roleResults.roleId', 'roleName')
    .sort({ resultsPublishedAt: -1, _id: 1 })
    .lean();
  return results.map(({ companyId, roleResults, ...result }) => ({
    ...result,
    company: companyId,
    roleResults: roleResults.map(({ roleId, ...rest }) => ({ ...rest, roleId: roleId?._id, roleName: roleId?.roleName })),
  }));
}

function topHiring(results, limit = 6) {
  const totals = new Map();
  results.forEach((r) => {
    const key = normalize(r.company.name);
    const entry = totals.get(key) ?? { companyId: r.company._id, name: r.company.name, selected: 0 };
    entry.selected += r.totalSelected ?? 0;
    totals.set(key, entry);
  });
  return [...totals.values()].sort((a, b) => b.selected - a.selected || a.name.localeCompare(b.name)).slice(0, limit);
}

// Seasons compared

export async function placementYears() {
  const seasons = await PlacementSeason.find().sort({ name: 1 }).lean();
  return Promise.all(
    seasons.map(async ({ name, isActive }) => {
      const [overall, roles, departments] = await Promise.all([
        overallPlacement(name),
        roleAnalytics({ placementYear: name }),
        departmentAnalytics(name),
      ]);
      const { salary, statusDistribution, ...metrics } = overall;
      return {
        ...metrics,
        season: name,
        isActive,
        rolesOffered: roles.totals.rolesOffered,
        associations: roles.totals.associations,
        roles: roles.rows.filter((r) => r.uniqueCompanies).map(({ roleId, name: role, uniqueCompanies }) => ({ roleId, role, uniqueCompanies })),
        departments: departments.map(({ roleDistribution, ...d }) => d),
      };
    }),
  );
}

export async function dashboard(placementYear) {
  const summary = 'name logo companyType placementYear visitDate recruitmentStatus';
  const [overall, roles, monthly, placementsByRole, results, visited, catalogue] = await Promise.all([
    overallPlacement(placementYear),
    roleAnalytics({ placementYear }),
    monthlyVisits(placementYear),
    offersByRole(placementYear),
    companyResults(placementYear),
    Company.find({ ...seasonFilter(placementYear), recruitmentStatus: { $in: VISITED_STATUSES }, visitDate: { $lte: new Date() } })
      .select(summary).sort({ visitDate: -1, _id: 1 }).limit(5).lean(),
    Role.countDocuments(),
  ]);
  const offered = roles.rows.filter((r) => r.uniqueCompanies > 0);
  const completed = [...results].sort((a, b) => b.recruitmentCompletedAt - a.recruitmentCompletedAt);
  return {
    stats: {
      ...overall,
      rolesOffered: roles.totals.rolesOffered,
      rolesInCatalogue: catalogue,
      associations: roles.totals.associations,
    },
    roleDistribution: offered.map(({ roleId, name, uniqueCompanies, totalAssociations }) => ({ roleId, role: name, uniqueCompanies, totalAssociations })),
    monthlyVisits: monthly,
    placementsByRole,
    statusDistribution: overall.statusDistribution,
    recentlyVisited: visited,
    recentlyCompleted: completed.slice(0, 5).map((r) => ({ ...r.company, completedAt: r.recruitmentCompletedAt, selected: r.totalSelected })),
    latestResults: results.slice(0, 5).map((r) => ({
      companyId: r.company._id, name: r.company.name, logo: r.company.logo, placementYear: r.placementYear,
      selected: r.totalSelected, highestPackage: r.highestPackage, publishedAt: r.resultsPublishedAt,
    })),
    topHiring: topHiring(results),
  };
}
