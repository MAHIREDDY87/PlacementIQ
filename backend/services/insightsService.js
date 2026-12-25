import {
  COUNTED_OFFER_STATUSES, DEFAULT_CIRCUITAL, DEPARTMENTS, HIRING_STATUSES, VISITED_STATUSES,
} from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { Application, College, Company, CompanyRole, MonthlySnapshot, PlacementResult, PlacementSeason, StudentOffer } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { percentage, round, salaryStats } from '../utils/stats.js';
import { loadEligible } from './analyticsService.js';
import { audit } from './auditService.js';

/*
 * Every figure and every list behind a figure comes from the same facts: loadFacts() reads the
 * records once, and measure() and records() narrow them with the same functions.
 *
 * - visit        a company whose drive is in VISITED_STATUSES, in the month of its visit date. Counted
 *                once per employer, whichever departments it hires.
 * - recruiting   a visiting company with at least one job recorded.
 * - opening      a job of a visiting company. Positions are the vacancies stated for those jobs.
 * - selection    a verified offer that was not withdrawn, in the month of its selection date. For a
 *                company with no verified offers at all, its published result total is used instead.
 * - null         nothing of that kind was recorded for the season. Zero means it was, and none match.
 */

const IST = 5.5 * 36e5;
const monthOf = (value) => new Date(value).toISOString().slice(0, 7);
/** Times (unlike visit and selection days, which are stored as UTC days) belong to a day in India. */
const localMonth = (value) => monthOf(new Date(value).getTime() + IST);
const distinct = (values) => new Set(values.map(String)).size;
const sum = (values) => values.reduce((a, b) => a + b, 0);
const id = String;

// Departments: circuital or not

export async function getGrouping() {
  const college = await College.findById(currentCollege()).select('circuitalDepartments').lean();
  const own = college?.circuitalDepartments;
  return { circuital: own ?? DEFAULT_CIRCUITAL, isDefault: !own };
}

export function saveGrouping({ circuital }, actor) {
  return withTransaction(async (session) => {
    const college = await College.findById(currentCollege()).session(session);
    const previous = college.toObject();
    college.circuitalDepartments = circuital;
    await college.save({ session });
    await audit({ session, actor, action: 'college.departmentGroups', entityType: 'College', entity: college, previous, updated: college });
    return { circuital, isDefault: circuital === null };
  });
}

/** "Other" and missing departments belong to neither group unless the college says so. */
const groupOf = (department, circuital) => {
  if (circuital.has(department)) return 'circuital';
  return !department || department === 'Other' ? null : 'nonCircuital';
};

// Facts

const bySeason = (placementYear) => (placementYear ? { placementYear } : {});

async function loadFacts(placementYear) {
  const [grouping, companies, offers, results] = await Promise.all([
    getGrouping(),
    Company.find({ ...bySeason(placementYear), recruitmentStatus: { $ne: 'Cancelled' } }).select('-notes -createdBy -description -__v').lean(),
    StudentOffer.aggregate([
      { $match: { ...bySeason(placementYear), verificationStatus: { $in: ['Verified', 'Pending'] } } },
      { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
      { $addFields: { department: { $ifNull: [{ $first: '$student.department' }, 'Other'] } } },
      { $project: { student: 0 } },
    ]),
    PlacementResult.find({ ...bySeason(placementYear), status: 'Published' }).lean(),
  ]);
  const circuital = new Set(grouping.circuital);
  const byId = new Map(companies.map((c) => [id(c._id), c]));
  const companyIds = companies.map((c) => c._id);
  const [openings, applications] = await Promise.all([
    CompanyRole.find({ companyId: { $in: companyIds } }).select('-rounds.link -normalizedJobTitle -__v').populate('roleId', 'roleName category').lean(),
    Application.aggregate([
      { $match: { companyId: { $in: companyIds }, stage: { $ne: 'Withdrawn' } } },
      { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
      { $project: { companyId: 1, openingId: 1, createdAt: 1, department: { $ifNull: [{ $first: '$student.department' }, 'Other'] } } },
    ]),
  ]);
  openings.forEach((o) => {
    o.company = byId.get(id(o.companyId));
    const groups = new Set(o.eligibleBranches.map((d) => groupOf(d, circuital)));
    o.groups = { circuital: !o.eligibleBranches.length || groups.has('circuital'), nonCircuital: !o.eligibleBranches.length || groups.has('nonCircuital') };
  });
  const roleName = new Map(openings.filter((o) => o.roleId).map((o) => [id(o.roleId._id), o.roleId.roleName]));
  const known = offers.filter((o) => byId.has(id(o.companyId)));
  const verified = known.filter((o) => o.verificationStatus === 'Verified');
  const selections = verified.filter((o) => COUNTED_OFFER_STATUSES.includes(o.offerStatus)).map((o) => ({
    basis: 'offer', count: 1, company: byId.get(id(o.companyId)), roleId: o.roleId, role: roleName.get(id(o.roleId)) ?? null, department: o.department,
    group: groupOf(o.department, circuital), student: `${o.studentId}|${o.placementYear}`, package: o.package, date: o.selectionDate, offerStatus: o.offerStatus, updatedAt: o.updatedAt,
  }));
  // A company with verified offers is counted from those alone, even when every one was withdrawn.
  const withOffers = new Set(verified.map((o) => id(o.companyId)));
  const reported = results.filter((r) => byId.has(id(r.companyId)));
  // Companies whose selections are known, even if the number is zero.
  const decided = new Set([...verified, ...reported.filter((r) => r.totalSelected !== null)].map((r) => byId.get(id(r.companyId))));
  const openingById = new Map(openings.map((o) => [id(o._id), o]));
  return withRecorded({
    placementYear, grouping, circuital, companies, openings, selections, decided,
    applications: applications.filter((a) => openingById.has(id(a.openingId))).map((a) => ({ ...a, opening: openingById.get(id(a.openingId)), company: byId.get(id(a.companyId)) })),
    pending: known.filter((o) => o.verificationStatus === 'Pending' && o.offerStatus !== 'Withdrawn').map((o) => ({ company: byId.get(id(o.companyId)), date: o.selectionDate, department: o.department, roleId: o.roleId, group: groupOf(o.department, circuital) })),
    results: reported.map((r) => ({ ...r, company: byId.get(id(r.companyId)), date: r.recruitmentCompletedAt ?? r.resultsPublishedAt, countsHere: !withOffers.has(id(r.companyId)) })),
    roleName,
  });
}

const withRecorded = (facts) => ({
  ...facts,
  recorded: {
    companies: facts.companies.length > 0, openings: facts.openings.length > 0, applications: facts.applications.length > 0,
    selections: facts.companies.some((c) => facts.decided.has(c)),
  },
});

/** One season's part of facts that were loaded for all seasons. */
function seasonFacts(facts, placementYear) {
  const own = (x) => x.company.placementYear === placementYear;
  return withRecorded({
    ...facts, placementYear, companies: facts.companies.filter((c) => c.placementYear === placementYear),
    openings: facts.openings.filter(own), selections: facts.selections.filter(own), pending: facts.pending.filter(own), results: facts.results.filter(own),
    applications: facts.applications.filter(own),
  });
}

// Narrowing. filters: month (2025-11), until (Date), department, category, roleId, company, status, offerStatus, basis

const inRange = (month, range) => !range || (month >= range[0] && month <= range[1]);
const inTime = (date, { month, range, until }) => (!month || monthOf(date) === month) && inRange(monthOf(date), range) && (!until || new Date(date) <= until);
const isCompany = (company, filters) =>
  (!filters.company || company.normalizedName === filters.company) && (!filters.verification || (company.verification ?? 'Unverified') === filters.verification)
  && (!filters.only || filters.only.has(company));
const TAKEN = ['Accepted', 'Joined'];
const hasStatus = (offer, wanted) => !wanted || (wanted === 'Taken' ? TAKEN.includes(offer.offerStatus) : offer.offerStatus === wanted);
/** Whether something open to these groups belongs to a category. */
const hiresFrom = (category, circuital, nonCircuital) => {
  if (!category) return true;
  if (category === 'both') return circuital && nonCircuital;
  if (category === 'circuitalOnly') return circuital && !nonCircuital;
  if (category === 'nonCircuitalOnly') return nonCircuital && !circuital;
  return category === 'circuital' ? circuital : nonCircuital;
};
/** For one person or department, "both" and "only" come down to the group itself. */
const groupMatches = (group, category) => !category || (category === 'both' ? group !== null : group === category.replace('Only', ''));
const STATUS = { upcoming: ['Upcoming'], hiring: HIRING_STATUSES, completed: ['Completed'] };

function pickOpenings(facts, filters) {
  const statuses = STATUS[filters.status] ?? VISITED_STATUSES;
  return facts.openings.filter((o) =>
    statuses.includes(o.company.recruitmentStatus) && inTime(o.company.visitDate, filters) && isCompany(o.company, filters)
    && (!filters.roleId || id(o.roleId?._id) === filters.roleId)
    && (!filters.department || !o.eligibleBranches.length || o.eligibleBranches.includes(filters.department))
    && hiresFrom(filters.category, o.groups.circuital, o.groups.nonCircuital));
}

function pickCompanies(facts, filters) {
  const statuses = STATUS[filters.status] ?? VISITED_STATUSES;
  let companies = facts.companies.filter((c) => statuses.includes(c.recruitmentStatus) && inTime(c.visitDate, filters) && isCompany(c, filters));
  if (filters.department || filters.category || filters.roleId || filters.withJobs) {
    // The category is about the company: it may hire the two groups through different jobs.
    const jobs = pickOpenings(facts, { ...filters, category: undefined });
    companies = companies.filter((c) => {
      const own = jobs.filter((o) => o.company === c);
      return own.length > 0 && hiresFrom(filters.category, own.some((o) => o.groups.circuital), own.some((o) => o.groups.nonCircuital));
    });
  }
  return companies;
}

const matchesPerson = (s, filters) =>
  (!filters.department || s.department === filters.department) && (!filters.roleId || id(s.roleId) === filters.roleId)
  && groupMatches(s.group, filters.category);

/** Selections as rows of { company, department, role, count, basis }. */
function pickSelections(facts, filters) {
  const offers = facts.selections.filter((s) =>
    inTime(s.date, filters) && isCompany(s.company, filters) && matchesPerson(s, filters) && hasStatus(s, filters.offerStatus));
  if (filters.basis === 'offers' || filters.offerStatus) return offers;
  const reported = facts.results
    .filter((r) => r.countsHere && r.totalSelected !== null && inTime(r.date, filters) && isCompany(r.company, filters))
    .flatMap((r) => {
      const base = { basis: 'result', company: r.company, date: r.date, updatedAt: r.updatedAt, department: null, group: null, roleId: null, role: null };
      if (filters.roleId) return r.roleResults.map((x) => ({ ...base, roleId: x.roleId, role: facts.roleName.get(id(x.roleId)) ?? null, count: x.selectedCount }));
      if (r.departmentResults?.length) return r.departmentResults.map((d) => ({ ...base, department: d.department, group: groupOf(d.department, facts.circuital), count: d.selectedCount }));
      return [{ ...base, count: r.totalSelected }];
    })
    .filter((row) => row.count > 0 && matchesPerson(row, filters));
  return [...offers, ...reported];
}

/** Packages of single offers, plus the highest a company reported where that is all there is. */
function pickPackages(facts, filters) {
  const rows = pickSelections(facts, { ...filters, basis: 'offers' });
  const narrowed = filters.department || filters.category || filters.roleId || filters.basis === 'offers' || filters.offerStatus;
  const reported = narrowed ? [] : facts.results.filter((r) => r.highestPackage !== null && inTime(r.date, filters) && isCompany(r.company, filters));
  return { offers: rows, reported };
}

// Measuring

/** Fewer offers than this in one department could point to a person, so students do not see the packages. */
const PRIVATE_BELOW = 3;

function packageFigures(facts, filters, { admin }) {
  const { offers, reported } = pickPackages(facts, filters);
  if (!admin && filters.department && offers.length > 0 && offers.length < PRIVATE_BELOW) {
    return { ...salaryStats([]), hidden: true };
  }
  const stats = salaryStats(offers.map((o) => o.package));
  const highest = [stats.highest, ...reported.map((r) => r.highestPackage)].filter((v) => v !== null);
  return { ...stats, highest: highest.length ? Math.max(...highest) : null, hidden: false };
}

function measure(facts, filters = {}, viewer = {}) {
  const { recorded } = facts;
  const companies = pickCompanies(facts, filters);
  const openings = pickOpenings(facts, filters);
  const selections = pickSelections(facts, filters);
  const offers = selections.filter((s) => s.basis === 'offer');
  const stated = openings.filter((o) => (o.vacancies ?? null) !== null);
  const packages = packageFigures(facts, filters, viewer);
  const applications = facts.applications.filter((a) =>
    (!filters.month || localMonth(a.createdAt) === filters.month) && inRange(localMonth(a.createdAt), filters.range) && (!filters.until || a.createdAt <= filters.until) && isCompany(a.company, filters)
    && matchesPerson({ department: a.department, group: groupOf(a.department, facts.circuital), roleId: a.opening.roleId?._id }, filters));
  const inGroup = (group) => (recorded.selections ? sum(selections.filter((s) => s.group === group).map((s) => s.count)) : null);
  return {
    companiesVisited: recorded.companies ? distinct(companies.map((c) => c.normalizedName)) : null,
    companiesRecruiting: recorded.openings ? distinct(openings.map((o) => o.company.normalizedName)) : null,
    openings: recorded.openings ? openings.length : null,
    positions: stated.length ? sum(stated.map((o) => o.vacancies)) : null,
    openingsWithPositions: stated.length,
    applications: recorded.applications ? applications.length : null,
    selections: recorded.selections ? sum(selections.map((s) => s.count)) : null,
    selectionsFromResults: sum(selections.filter((s) => s.basis === 'result').map((s) => s.count)),
    // People can only be told apart in offers, not in a company's totals.
    studentsSelected: recorded.selections && (offers.length || !selections.length) ? distinct(offers.map((s) => s.student)) : null,
    acceptedOffers: recorded.selections ? offers.filter((s) => TAKEN.includes(s.offerStatus)).length : null,
    circuitalSelections: inGroup('circuital'),
    nonCircuitalSelections: inGroup('nonCircuital'),
    unassignedSelections: inGroup(null),
    pendingSelections: facts.pending.filter((p) => inTime(p.date, filters) && isCompany(p.company, filters) && matchesPerson(p, filters)).length,
    highestPackage: packages.highest, averagePackage: packages.average, medianPackage: packages.median, lowestPackage: packages.lowest,
    packagesFrom: packages.count, packagesHidden: packages.hidden,
  };
}

/** Where the records came from, how many were checked, and when anything last changed. */
function provenance(facts, filters = {}) {
  const companies = pickCompanies(facts, filters);
  const openings = pickOpenings(facts, filters);
  const selections = pickSelections(facts, filters);
  const status = (value) => companies.filter((c) => (c.verification ?? 'Unverified') === value).length;
  const sources = new Map();
  companies.forEach((c) => {
    const source = { type: c.sourceType ?? 'Not recorded', name: c.sourceName ?? '', url: c.sourceUrl ?? '' };
    const key = JSON.stringify(source);
    sources.set(key, { ...source, companies: (sources.get(key)?.companies ?? 0) + 1 });
  });
  const times = [...companies, ...openings, ...selections].map((x) => new Date(x.updatedAt).getTime()).filter(Boolean);
  return {
    records: companies.length, verified: status('Verified'), pending: status('Pending verification'), unverified: status('Unverified'),
    sources: [...sources.values()].sort((a, b) => b.companies - a.companies),
    lastUpdated: times.length ? new Date(times.reduce((a, b) => Math.max(a, b))) : null,
  };
}

// Months of a season

const nextMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/** From the season's first to last month, widened when a record falls outside them. */
function monthsOf(season, facts) {
  const start = Number(facts.placementYear.slice(0, 4));
  const dates = [
    monthOf(season?.startDate ?? Date.UTC(start, 6, 1)), monthOf(season?.endDate ?? Date.UTC(start + 1, 5, 30)),
    ...pickCompanies(facts, {}).map((c) => monthOf(c.visitDate)), ...pickSelections(facts, {}).map((s) => monthOf(s.date)),
  ].sort();
  const months = [];
  for (let key = dates[0]; key <= dates.at(-1) && months.length < 36; key = nextMonth(key)) months.push(key);
  return months;
}

const seasonOf = (name) => PlacementSeason.findOne({ name }).lean();
const thisMonth = (now = Date.now()) => localMonth(now);

const FIGURES = [
  'companiesVisited', 'companiesRecruiting', 'openings', 'selections', 'studentsSelected', 'acceptedOffers', 'circuitalSelections', 'nonCircuitalSelections',
  'highestPackage', 'averagePackage', 'medianPackage', 'lowestPackage',
];

/** A month that has not come yet has no figures, unless something is already recorded in it. */
function monthEntry(facts, month, filters, viewer) {
  const scope = { ...filters, month };
  const upcoming = month > thisMonth();
  const figures = measure(facts, scope, viewer);
  const empty = !figures.companiesVisited && !figures.selections;
  const state = upcoming ? 'upcoming' : month === thisMonth() ? 'current' : 'finished';
  return { month, state, figures: upcoming && empty ? null : figures };
}

export async function monthly({ placementYear, department, category }, viewer) {
  const [facts, season, snapshots] = await Promise.all([loadFacts(placementYear), seasonOf(placementYear), MonthlySnapshot.find({ placementYear }).lean()]);
  const filters = { department, category };
  const months = monthsOf(season, facts).map((month) => {
    const entry = monthEntry(facts, month, filters, viewer);
    const snapshot = !department && !category && snapshots.find((s) => s.month === month);
    if (!snapshot) return entry;
    const was = snapshot.figures instanceof Map ? Object.fromEntries(snapshot.figures) : snapshot.figures;
    const now = entry.figures ?? {};
    return {
      ...entry,
      closed: { at: snapshot.closedAt, changes: FIGURES.filter((key) => (was[key] ?? null) !== (now[key] ?? null)).map((key) => ({ key, was: was[key] ?? null, now: now[key] ?? null })) },
    };
  });
  return { placementYear, months, total: measure(facts, filters, viewer), provenance: provenance(facts, filters) };
}

/** The companies, jobs and departments behind one month. */
export async function monthDetail({ placementYear, month }, viewer) {
  const facts = await loadFacts(placementYear);
  const filters = { month };
  const entry = monthEntry(facts, month, filters, viewer);
  const roles = new Map();
  pickOpenings(facts, filters).forEach((o) => {
    const key = o.originalJobTitle.trim().toLowerCase();
    const row = roles.get(key) ?? { title: o.originalJobTitle, companies: new Set(), openings: 0 };
    row.companies.add(o.company.name);
    row.openings += 1;
    roles.set(key, row);
  });
  return {
    ...entry,
    companies: companyRows(facts, filters),
    roles: [...roles.values()].map((r) => ({ ...r, companies: [...r.companies].sort() })).sort((a, b) => b.openings - a.openings || a.title.localeCompare(b.title)),
    departments: await departmentRows(facts, filters),
    provenance: provenance(facts, filters),
  };
}

// Closing months

export function closeMonths({ placementYear, month, reason = '' }, actor) {
  return withTransaction(async (session) => {
    const [facts, season] = await Promise.all([loadFacts(placementYear), seasonOf(placementYear)]);
    if (!season) throw notFound('Season');
    const finished = monthsOf(season, facts).filter((m) => m < thisMonth());
    if (month && !finished.includes(month)) throw badRequest('Only a finished month of this season can be closed');
    const existing = await MonthlySnapshot.find({ placementYear }).session(session);
    const targets = month ? [month] : finished.filter((m) => !existing.some((s) => s.month === m));
    if (!targets.length) throw conflict('Every finished month is already closed');
    for (const key of targets) {
      const previous = existing.find((s) => s.month === key);
      if (previous && reason.trim().length < 5) throw badRequest('Say why this closed month is being closed again', [{ field: 'reason', message: 'Give a short reason' }]);
      const figures = measure(facts, { month: key }, { admin: true });
      const snapshot = previous ?? new MonthlySnapshot({ placementYear, month: key });
      const before = previous?.toObject({ flattenMaps: true });
      snapshot.set({ figures: Object.fromEntries(FIGURES.map((f) => [f, figures[f]])), closedAt: new Date(), closedBy: actor._id, reason });
      await snapshot.save({ session });
      await audit({ session, actor, action: previous ? 'month.reclose' : 'month.close', entityType: 'MonthlySnapshot', entity: snapshot, previous: before, updated: snapshot.toObject({ flattenMaps: true }), reason });
    }
    return { closed: targets };
  });
}

// Departments

/** Every department with anything recorded. Percentages need individual offers and an eligible count. */
async function departmentRows(facts, filters, eligible) {
  const counts = (eligible ?? (await loadEligible(facts.placementYear))).byDepartment;
  const selections = pickSelections(facts, filters);
  const openings = pickOpenings(facts, filters);
  // Totals without departments may hide students of any department.
  const unassigned = selections.some((s) => s.basis === 'result' && !s.department);
  return DEPARTMENTS.filter((d) => (!filters.department || d === filters.department) && groupMatches(groupOf(d, facts.circuital), filters.category)).map((department) => {
    const own = selections.filter((s) => s.department === department);
    const offers = own.filter((s) => s.basis === 'offer');
    const reported = own.length > offers.length;
    const students = distinct(offers.map((s) => s.student));
    const eligibleStudents = counts.get(department) ?? null;
    return {
      department, group: groupOf(department, facts.circuital), eligibleStudents,
      openings: facts.recorded.openings ? openings.filter((o) => !o.eligibleBranches.length || o.eligibleBranches.includes(department)).length : null,
      selections: facts.recorded.selections ? sum(own.map((s) => s.count)) : null,
      studentsSelected: facts.recorded.selections && !reported ? students : null,
      percentage: facts.recorded.selections && !reported ? percentage(students, eligibleStudents) : null,
      incomplete: reported || unassigned,
    };
  }).filter((d) => d.eligibleStudents !== null || d.selections);
}

// Comparing seasons

const slotOf = (placementYear, season, mm) => {
  const startYear = Number(placementYear.slice(0, 4));
  const first = season ? new Date(season.startDate).getUTCMonth() + 1 : 7;
  return `${Number(mm) >= first ? startYear : startYear + 1}-${mm}`;
};

export async function compare({ first, second, month: mm, department }, viewer) {
  const sides = await Promise.all([first, second].map(async (placementYear) => {
    const [facts, season, eligible] = await Promise.all([loadFacts(placementYear), seasonOf(placementYear), loadEligible(placementYear)]);
    const month = mm ? slotOf(placementYear, season, mm) : undefined;
    const filters = { month, department };
    const upcoming = Boolean(month) && month > thisMonth();
    const figures = month ? monthEntry(facts, month, { department }, viewer).figures : measure(facts, filters, viewer);
    return {
      placementYear, month: month ?? null, upcoming, running: Boolean(season && new Date(season.endDate) > new Date()),
      figures, eligibleStudents: department ? eligible.byDepartment.get(department) ?? null : eligible.total,
      departments: await departmentRows(facts, filters, eligible),
      months: monthsOf(season, facts).map((m) => {
        const { figures: f } = monthEntry(facts, m, { department }, viewer);
        return { month: m, slot: m.slice(5), figures: f && Object.fromEntries(FIGURES.map((k) => [k, f[k]])) };
      }),
      provenance: provenance(facts, filters),
    };
  }));
  return { sides };
}

// Circuital and non-circuital

export async function categories({ placementYear }, viewer) {
  const facts = await loadFacts(placementYear);
  const groups = Object.fromEntries(['circuital', 'nonCircuital'].map((category) => [category, measure(facts, { category }, viewer)]));
  const visiting = pickCompanies(facts, {});
  const withJobs = distinct(pickOpenings(facts, {}).map((o) => o.company.normalizedName));
  return {
    placementYear: placementYear ?? null, grouping: facts.grouping, groups,
    companies: facts.recorded.companies ? {
      total: distinct(visiting.map((c) => c.normalizedName)),
      both: distinct(pickCompanies(facts, { category: 'both' }).map((c) => c.normalizedName)),
      withoutJobs: distinct(visiting.map((c) => c.normalizedName)) - withJobs,
    } : null,
    openingsForBoth: facts.recorded.openings ? pickOpenings(facts, { category: 'both' }).length : null,
    unassignedSelections: measure(facts, {}, viewer).unassignedSelections,
    departments: await departmentRows(facts, {}),
    provenance: provenance(facts),
  };
}

// Placement Opportunity Index

/**
 * For a department: the average of (jobs open to it as a share of all jobs) and (its students
 * selected as a share of those eligible), each out of 100. It needs openings, eligible students
 * and selections, so it is not raised by companies that only visit.
 */
function indexRow(row, totalOpenings) {
  const access = row.openings === null || !totalOpenings ? null : round((row.openings / totalOpenings) * 100, 1);
  const outcome = row.percentage;
  return {
    ...row, access, outcome,
    openingsPer100: row.openings === null || !row.eligibleStudents ? null : round((row.openings / row.eligibleStudents) * 100, 1),
    index: access === null || outcome === null ? null : round((access + outcome) / 2, 1),
  };
}

async function opportunityFor(placementYear) {
  const facts = await loadFacts(placementYear);
  const total = pickOpenings(facts, {}).length;
  const rows = (await departmentRows(facts, {})).map((r) => indexRow(r, total));
  const scored = (list) => {
    const known = list.filter((r) => r.index !== null);
    const students = sum(known.map((r) => r.eligibleStudents));
    // Weighted by students, so a small department does not swing the college's figure.
    return known.length ? { index: round(sum(known.map((r) => r.index * r.eligibleStudents)) / students, 1), departments: known.length, eligibleStudents: students } : null;
  };
  return {
    placementYear, totalOpenings: facts.recorded.openings ? total : null, companiesVisited: measure(facts).companiesVisited,
    overall: scored(rows), circuital: scored(rows.filter((r) => r.group === 'circuital')), nonCircuital: scored(rows.filter((r) => r.group === 'nonCircuital')),
    departments: rows, provenance: provenance(facts),
  };
}

export async function opportunity({ placementYear }) {
  const names = await PlacementSeason.distinct('name');
  const seasons = await Promise.all([...new Set([...names, placementYear])].sort().map(opportunityFor));
  const current = seasons.find((s) => s.placementYear === placementYear);
  return { ...current, seasons: seasons.map(({ departments, provenance: p, ...s }) => s) };
}

// Progress to the same day in every season

const shiftYears = (date, years) => {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
};

export async function progress({ placementYear, on }, viewer) {
  const [all, seasons] = await Promise.all([loadFacts(), PlacementSeason.find().sort({ name: 1 }).lean()]);
  const target = seasons.find((s) => s.name === placementYear);
  if (!target) throw notFound('Season');
  const now = on ?? new Date(Math.floor((Date.now() + IST) / 864e5) * 864e5);
  // A season that is over is compared at its last day.
  const point = new Date(Math.min(now, target.endDate));
  if (point < target.startDate) throw badRequest('This season has not started yet');
  const startYear = (name) => Number(name.slice(0, 4));
  const items = await Promise.all(seasons.filter((s) => s.name <= placementYear).map(async (season) => {
    const facts = seasonFacts(all, season.name);
    const until = shiftYears(point, startYear(season.name) - startYear(placementYear));
    const isTarget = season.name === placementYear;
    const eligible = (await loadEligible(season.name)).total;
    const at = measure(facts, { until }, viewer);
    const final = !isTarget || point >= target.endDate ? measure(facts, {}, viewer) : null;
    const points = monthsOf(season, facts).filter((m) => !isTarget || `${m}-01` <= point.toISOString().slice(0, 10)).map((month) => {
      const [y, m] = month.split('-').map(Number);
      const end = new Date(Math.min(Date.UTC(y, m, 1) - 1, isTarget ? point : Infinity));
      const f = measure(facts, { until: end }, viewer);
      return { slot: month.slice(5), month, companiesVisited: f.companiesVisited, openings: f.openings, selections: f.selections };
    });
    return {
      placementYear: season.name, until, isTarget, eligibleStudents: eligible, figures: at, final,
      percentage: at.studentsSelected === null || at.selectionsFromResults ? null : percentage(at.studentsSelected, eligible), points,
    };
  }));
  const span = target.endDate - target.startDate;
  return { placementYear, point, finished: point >= target.endDate, elapsed: Math.min(100, Math.round(((point - target.startDate) / span) * 100)), seasons: items, provenance: provenance(seasonFacts(all, placementYear)) };
}

// The same months of every season

/**
 * One period, such as December or August to December, in every season. While the current season is
 * inside the period, earlier seasons can be cut at the same day, so a part is not set against a whole.
 */
export async function samePeriod({ from, to = from, sameDay }, viewer) {
  const [all, seasons] = await Promise.all([loadFacts(), PlacementSeason.find().sort({ name: -1 }).lean()]);
  const today = new Date(Math.floor((Date.now() + IST) / 864e5) * 864e5);
  const running = seasons.find((s) => s.startDate <= today && today <= new Date(+s.endDate + 864e5 - 1));
  const rangeOf = (season) => [slotOf(season.name, season, from), slotOf(season.name, season, to)];
  if (seasons.some((s) => rangeOf(s)[0] > rangeOf(s)[1])) throw badRequest('The last month must come after the first within a season', [{ field: 'to', message: 'Choose a later month' }]);
  const inside = Boolean(running) && inRange(thisMonth(), rangeOf(running));
  const startYear = (name) => Number(name.slice(0, 4));
  return {
    from, to, today, canCut: inside, cut: inside && sameDay,
    seasons: seasons.map((season) => {
      const facts = seasonFacts(all, season.name);
      const range = rangeOf(season);
      const until = inside && sameDay ? shiftYears(today, startYear(season.name) - startYear(running.name)) : undefined;
      const upcoming = range[0] > thisMonth();
      const filters = { range, until };
      return {
        placementYear: season.name, isRunning: season === running, from: range[0], to: range[1], until: until ?? null, upcoming,
        figures: upcoming ? null : measure(facts, filters, viewer), companies: upcoming ? [] : companyRows(facts, filters), provenance: provenance(facts, filters),
      };
    }),
  };
}

// Timeline

const ASSESSMENTS = ['Online test', 'Resume screening', 'Group discussion'];
const INTERVIEWS = ['Technical interview', 'HR interview'];

export async function timeline({ placementYear }, viewer) {
  const [facts, season] = await Promise.all([loadFacts(placementYear), seasonOf(placementYear)]);
  const now = Date.now();
  const rounds = facts.openings.flatMap((o) => (o.rounds ?? []).filter((r) => r.startsAt).map((r) => ({ kind: r.kind, at: r.startsAt, name: `${o.company.name}: ${r.name}`, openingId: o._id })));
  const months = monthsOf(season, facts).map((month) => {
    const entry = monthEntry(facts, month, {}, viewer);
    const held = (kinds) => rounds.filter((r) => kinds.includes(r.kind) && localMonth(r.at) === month && new Date(r.at) <= now).map(({ name, openingId }) => ({ name, openingId }));
    const selections = new Map();
    pickSelections(facts, { month }).forEach((s) => selections.set(s.company, (selections.get(s.company) ?? 0) + s.count));
    return {
      month, slot: month.slice(5), state: entry.state, figures: entry.figures,
      visits: pickCompanies(facts, { month }).sort((a, b) => a.visitDate - b.visitDate).map((c) => ({ companyId: c._id, name: c.name, at: c.visitDate })),
      // Past seasons are often typed in later, so only jobs recorded before the visit say when they were announced.
      announced: facts.openings.filter((o) => localMonth(o.createdAt) === month && o.createdAt <= o.company.visitDate).map((o) => ({ openingId: o._id, name: `${o.company.name}: ${o.originalJobTitle}` })),
      deadlines: facts.openings.filter((o) => o.applicationDeadline && monthOf(o.applicationDeadline) === month).map((o) => ({ openingId: o._id, name: `${o.company.name}: ${o.originalJobTitle}` })),
      assessments: held(ASSESSMENTS), interviews: held(INTERVIEWS),
      selections: [...selections].map(([company, count]) => ({ companyId: company._id, name: company.name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      results: facts.results.filter((r) => r.resultsPublishedAt && localMonth(r.resultsPublishedAt) === month).map((r) => ({ companyId: r.company._id, name: r.company.name })),
    };
  });
  return { placementYear, thisSlot: thisMonth().slice(5), months, provenance: provenance(facts) };
}

// The records behind a figure

const sourceOf = (c) => ({ type: c.sourceType ?? 'Not recorded', name: c.sourceName ?? '', url: c.sourceUrl ?? '' });

function companyRows(facts, filters) {
  const jobs = pickOpenings(facts, ['circuital', 'nonCircuital'].includes(filters.category) ? filters : { ...filters, category: undefined });
  // Selections of these companies whenever they were made, for the same department or role.
  const selections = pickSelections(facts, { ...filters, month: undefined, range: undefined, until: undefined });
  return pickCompanies(facts, filters).sort((a, b) => a.visitDate - b.visitDate || a.name.localeCompare(b.name)).map((c) => ({
    _id: c._id, name: c.name, logo: c.logo, visitDate: c.visitDate, placementYear: c.placementYear, status: c.recruitmentStatus,
    verification: c.verification ?? 'Unverified', source: sourceOf(c), updatedAt: c.updatedAt,
    jobs: jobs.filter((o) => o.company === c).map((o) => ({ _id: o._id, title: o.originalJobTitle, eligibleBranches: o.eligibleBranches, package: o.package, vacancies: o.vacancies ?? null })),
    selected: facts.decided.has(c) ? sum(selections.filter((s) => s.company === c).map((s) => s.count)) : null,
  }));
}

const ROWS = {
  companies: companyRows,
  openings: (facts, filters) => pickOpenings(facts, filters).map((o) => ({
    _id: o._id, title: o.originalJobTitle, role: o.roleId?.roleName ?? null, companyId: o.company._id, company: o.company.name, visitDate: o.company.visitDate, placementYear: o.company.placementYear,
    eligibleBranches: o.eligibleBranches, minimumCGPA: o.minimumCGPA ?? null, minimumTenth: o.minimumTenth ?? null, minimumTwelfth: o.minimumTwelfth ?? null, activeBacklogsAllowed: o.activeBacklogsAllowed,
    package: o.package, vacancies: o.vacancies ?? null, verification: o.company.verification ?? 'Unverified',
  })).sort((a, b) => a.visitDate - b.visitDate || a.company.localeCompare(b.company) || a.title.localeCompare(b.title)),
  /** Grouped, so no row is about a named person. */
  selections(facts, filters) {
    const groups = new Map();
    pickSelections(facts, filters).forEach((s) => {
      const key = `${s.company._id}|${s.department}|${s.basis}`;
      const row = groups.get(key) ?? { _id: key, companyId: s.company._id, company: s.company.name, placementYear: s.company.placementYear, department: s.department, group: s.group, basis: s.basis, roles: new Set(), count: 0, lastDate: s.date };
      row.count += s.count;
      if (s.role) row.roles.add(s.role);
      if (s.date > row.lastDate) row.lastDate = s.date;
      groups.set(key, row);
    });
    return [...groups.values()].map((r) => ({ ...r, roles: [...r.roles].sort() })).sort((a, b) => a.company.localeCompare(b.company) || (a.department ?? '~').localeCompare(b.department ?? '~'));
  },
  departments: async (facts, filters) => (await departmentRows(facts, filters)).map((d) => ({ _id: d.department, ...d })),
  packages(facts, filters, viewer) {
    if (packageFigures(facts, filters, viewer).hidden) return [];
    const { offers, reported } = pickPackages(facts, filters);
    const groups = new Map();
    offers.forEach((o) => {
      const key = `${o.company._id}|${o.roleId}|${o.package}`;
      const row = groups.get(key) ?? { _id: key, companyId: o.company._id, company: o.company.name, placementYear: o.company.placementYear, role: o.role, package: o.package, count: 0, basis: 'offer' };
      row.count += 1;
      groups.set(key, row);
    });
    const best = reported.map((r) => ({ _id: `result|${r._id}`, companyId: r.company._id, company: r.company.name, placementYear: r.company.placementYear, role: null, package: r.highestPackage, count: null, basis: 'result' }));
    return [...groups.values(), ...best].sort((a, b) => b.package - a.package || a.company.localeCompare(b.company));
  },
};

export async function records({ metric, page, limit, placementYear, ...filters }, viewer) {
  const facts = await loadFacts(placementYear);
  const rows = await ROWS[metric](facts, filters, viewer);
  // Beside a list of companies, the figures are about exactly those companies and the jobs shown with them.
  const scope = metric !== 'companies' ? filters : {
    ...filters, only: new Set(pickCompanies(facts, filters)), category: ['circuital', 'nonCircuital'].includes(filters.category) ? filters.category : undefined,
  };
  const named = new Map(facts.companies.map((c) => [c.normalizedName, c.name]));
  const roles = [...facts.roleName].map(([value, label]) => ({ value, label }));
  const byLabel = (a, b) => a.label.localeCompare(b.label);
  return {
    metric, figures: measure(facts, scope, viewer), items: rows.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: rows.length, pages: Math.max(1, Math.ceil(rows.length / limit)) },
    options: {
      companies: [...named].map(([value, label]) => ({ value, label })).sort(byLabel), roles: roles.sort(byLabel),
      months: [...new Set([...pickCompanies(facts, {}).map((c) => monthOf(c.visitDate)), ...pickSelections(facts, {}).map((s) => monthOf(s.date))])].sort(),
    },
    provenance: provenance(facts, filters),
  };
}
