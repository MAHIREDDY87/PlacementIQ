import { APPLY_STATUSES, ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { AcademicRecord, Application, Company, CompanyRole, PlacementSeason, StudentOffer, User } from '../models/index.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { toCsv } from '../utils/csv.js';
import { checkFit, deadlinePassed } from '../utils/eligibility.js';
import { normalize } from '../utils/text.js';
import { audit } from './auditService.js';
import { lockCompany } from './locks.js';
import { createOfferIn } from './offerService.js';
import { listFiles, missingFiles } from './studentFileService.js';

const LIVE = ['Applied', 'In rounds'];
/** Openings saved before these fields existed do not have them. */
const withDefaults = (opening) => ({
  jobType: 'Full time', vacancies: null, fixedPay: null, stipend: null, bond: '', minimumTenth: null, minimumTwelfth: null,
  graduationYears: [], acceptsApplications: false, rounds: [], questions: [], attachments: [], ...opening,
});
const COMPANY_FIELDS = 'name logo website description companyType driveType visitDate placementYear recruitmentStatus location';

/** Everything about the student that decides whether they may apply. */
async function loadStudent(user, session = null) {
  const [card, offers, applications, seasons] = await Promise.all([
    AcademicRecord.findOne({ studentId: user._id }).session(session).lean(),
    StudentOffer.find({ studentId: user._id, verificationStatus: 'Verified', offerStatus: { $nin: ['Withdrawn', 'Declined'] } }).session(session).lean(),
    Application.find({ studentId: user._id }).session(session).lean(),
    PlacementSeason.find().select('name offerRules').session(session).lean(),
  ]);
  return { user, card, offers, applications, seasons };
}

/** Offer rules look at one season at a time. `seasonOf` gives the season of an application. */
function fitFor(opening, company, me, seasonOf) {
  const season = company.placementYear;
  return checkFit({
    opening, student: me.user, card: me.card,
    rules: me.seasons.find((s) => s.name === season)?.offerRules,
    offers: me.offers.filter((o) => o.placementYear === season),
    activeApplications: me.applications.filter((a) => LIVE.includes(a.stage) && String(a.openingId) !== String(opening._id) && seasonOf(a) === season).length,
  });
}

/** Why nobody can apply right now, or null when they can. */
export function closedBecause(opening, company) {
  if (!opening.acceptsApplications) return 'Applications are not taken in this app';
  if (!APPLY_STATUSES.includes(company.recruitmentStatus)) return 'Applications are closed for this drive';
  if (deadlinePassed(opening.applicationDeadline)) return 'The deadline has passed';
  return null;
}

const isStudent = (user) => user.role === ROLES.STUDENT;

async function present(opening, company, user, me, seasonOf) {
  const closed = closedBecause(opening, company);
  const { normalizedJobTitle, __v, ...rest } = withDefaults(opening);
  const base = { ...rest, company, open: !closed, closedBecause: closed };
  if (!me) return base;
  const application = me.applications.find((a) => String(a.openingId) === String(opening._id)) ?? null;
  return {
    ...base,
    // Joining links are only for people taking part.
    rounds: rest.rounds.map(({ link, ...round }) => (application && LIVE.includes(application.stage) ? { ...round, link } : round)),
    fit: fitFor(opening, company, me, seasonOf),
    application: application && { _id: application._id, stage: application.stage, currentRound: application.currentRound, rounds: application.rounds },
    saved: Boolean(me.card?.saved?.some((id) => String(id) === String(opening._id))),
  };
}

export async function listOpenings({ placementYear, search, department, jobType, show, sort, page, limit }, user) {
  const companies = new Map((await Company.find({ recruitmentStatus: { $ne: 'Cancelled' }, ...(placementYear && { placementYear }) }).select(COMPANY_FIELDS).lean())
    .map((c) => [String(c._id), c]));
  const openings = await CompanyRole.find({
    companyId: { $in: [...companies.keys()] },
    ...(jobType && { jobType }),
    ...(department && { $or: [{ eligibleBranches: { $size: 0 } }, { eligibleBranches: department }] }),
  }).populate('roleId', 'roleName category').lean();

  const me = isStudent(user) ? await loadStudent(user) : null;
  const seasonOf = await applicationSeasons(me);
  let items = await Promise.all(openings.map((o) => present(o, companies.get(String(o.companyId)), user, me, seasonOf)));
  if (search) {
    const term = normalize(search);
    items = items.filter((o) => [o.originalJobTitle, o.company.name, o.roleId?.roleName ?? '', o.jobLocation, ...o.requiredSkills].some((v) => normalize(v).includes(term)));
  }
  if (show === 'open') items = items.filter((o) => o.open);
  if (show === 'eligible') items = items.filter((o) => o.fit?.result === 'Eligible');
  if (show === 'saved') items = items.filter((o) => o.saved);
  const time = (value, missing) => (value ? new Date(value).getTime() : missing);
  const order = {
    newest: (a, b) => time(b.createdAt, 0) - time(a.createdAt, 0),
    deadline: (a, b) => b.open - a.open || time(a.applicationDeadline, Infinity) - time(b.applicationDeadline, Infinity) || 0,
    package: (a, b) => (b.package ?? -1) - (a.package ?? -1),
    company: (a, b) => a.company.name.localeCompare(b.company.name),
  }[sort];
  items.sort((a, b) => order(a, b) || a.company.name.localeCompare(b.company.name) || a.originalJobTitle.localeCompare(b.originalJobTitle));

  const total = items.length;
  items = items.slice((page - 1) * limit, page * limit);
  if (!me) await addApplicantCounts(items);
  return { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

/**
 * What matters to one student now: jobs their department can apply for, dates coming up and where
 * their applications stand. Another department can be looked at, but eligibility stays their own.
 */
export async function forYou({ placementYear, department = undefined }, user) {
  const shown = department === 'all' ? undefined : department ?? user.department ?? undefined;
  const [{ items }, events, journey] = await Promise.all([
    listOpenings({ placementYear, department: shown, sort: 'deadline', page: 1, limit: Number.MAX_SAFE_INTEGER }, user), planner({ placementYear }, user), listJourney(user),
  ]);
  const today = new Date(new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10));
  const brief = (o) => ({
    _id: o._id, title: o.originalJobTitle, company: o.company.name, logo: o.company.logo, companyId: o.company._id, package: o.package, deadline: o.applicationDeadline,
    visitDate: o.company.visitDate, open: o.open, fit: o.fit.result, stage: o.application?.stage ?? null, role: o.roleId?.roleName ?? null,
  });
  const upcoming = items.filter((o) => o.company.recruitmentStatus === 'Upcoming');
  const ids = new Set(items.map((o) => String(o._id)));
  const roles = new Map();
  items.forEach((o) => roles.set(o.originalJobTitle, (roles.get(o.originalJobTitle) ?? 0) + 1));
  const own = journey.filter((a) => !placementYear || a.company?.placementYear === placementYear);
  const count = (...stages) => own.filter((a) => stages.includes(a.stage)).length;
  return {
    department: shown ?? null, isOwn: Boolean(shown) && shown === user.department,
    companies: new Set(items.map((o) => String(o.company._id))).size, openings: items.length,
    eligibility: Object.fromEntries(['Eligible', 'Details needed', 'Not eligible'].map((r) => [r, items.filter((o) => o.fit.result === r).length])),
    openNow: items.filter((o) => o.open).slice(0, 6).map(brief), openNowTotal: items.filter((o) => o.open).length,
    upcoming: upcoming.sort((a, b) => a.company.visitDate - b.company.visitDate).slice(0, 6).map(brief), upcomingTotal: upcoming.length,
    // Rounds are the student's own; deadlines are for the jobs shown.
    dates: events.filter((e) => (e.kind === 'Round' ? new Date(e.at) >= Date.now() : e.kind === 'Deadline' && new Date(e.at) >= today && ids.has(String(e.openingId)))).slice(0, 8),
    roles: [...roles].map(([title, openings]) => ({ title, openings })).sort((a, b) => b.openings - a.openings || a.title.localeCompare(b.title)).slice(0, 8),
    applications: { total: own.length, inProgress: count('Applied', 'In rounds'), selected: count('Selected'), notSelected: count('Not selected') },
  };
}

async function applicationSeasons(me) {
  if (!me?.applications.length) return () => null;
  const companies = await Company.find({ _id: { $in: me.applications.map((a) => a.companyId) } }).select('placementYear').lean();
  const seasons = new Map(companies.map((c) => [String(c._id), c.placementYear]));
  return (application) => seasons.get(String(application.companyId));
}

async function addApplicantCounts(items) {
  const counts = await Application.aggregate([
    { $match: { openingId: { $in: items.map((o) => o._id) }, stage: { $ne: 'Withdrawn' } } },
    { $group: { _id: '$openingId', count: { $sum: 1 } } },
  ]);
  items.forEach((o) => { o.applicants = counts.find((c) => c._id.equals(o._id))?.count ?? 0; });
}

export async function getOpening(id, user) {
  const opening = await CompanyRole.findById(id).populate('roleId', 'roleName category').lean();
  if (!opening) throw notFound('Opening');
  const company = await Company.findById(opening.companyId).select(COMPANY_FIELDS).lean();
  const me = isStudent(user) ? await loadStudent(user) : null;
  const item = await present(opening, company, user, me, await applicationSeasons(me));
  if (me) {
    const files = await listFiles([user._id]);
    item.resumes = files.filter((f) => f.kind === 'resume');
    item.missingFiles = missingFiles(files, me.card);
  } else await addApplicantCounts([item]);
  item.others = await CompanyRole.find({ companyId: company._id, _id: { $ne: id } }).select('originalJobTitle package').sort({ originalJobTitle: 1 }).lean();
  return item;
}

export function apply(id, { resumeId = null, answers = [] }, user) {
  if (!isStudent(user)) throw badRequest('Only students can apply');
  return withTransaction(async (session) => {
    const found = await CompanyRole.findById(id).session(session).lean();
    if (!found) throw notFound('Opening');
    const opening = withDefaults(found);
    const company = await lockCompany(opening.companyId, session);
    const closed = closedBecause(opening, company);
    if (closed) throw conflict(closed);
    // One application at a time per student, so two sent together cannot both pass a limit.
    await User.updateOne({ _id: user._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
    const me = await loadStudent(user, session);
    const existing = me.applications.find((a) => String(a.openingId) === id);
    if (existing && existing.stage !== 'Withdrawn') throw conflict('You have already applied to this opening');
    const fit = fitFor(opening, company, me, await applicationSeasons(me));
    if (fit.result !== 'Eligible') {
      const reasons = fit.checks.filter((c) => c.state !== 'pass').map((c) => c.label.toLowerCase());
      throw conflict(fit.result === 'Not eligible' ? `You do not meet the requirements: ${reasons.join(', ')}` : `Fill in your marks first: ${reasons.join(', ')}`, fit.checks);
    }
    const files = await listFiles([user._id], session);
    const needed = missingFiles(files, me.card);
    if (needed.length) throw conflict(`Add these first: ${needed.map((f) => f.label).join(', ')}`);
    // The primary resume comes first, so it is the one sent when none is chosen.
    const resume = files.find((f) => f.kind === 'resume' && (!resumeId || String(f._id) === resumeId));
    if (!resume) throw badRequest('Choose one of your own resumes');
    const given = new Map(answers.map((a) => [a.questionId, a.answer]));
    const missing = opening.questions.find((q) => q.required && !given.get(String(q._id)));
    if (missing) throw badRequest(`Answer the question "${missing.text}"`);
    const kept = opening.questions.filter((q) => given.get(String(q._id))).map((q) => ({ questionId: q._id, answer: given.get(String(q._id)) }));
    return Application.findOneAndUpdate(
      { openingId: opening._id, studentId: user._id },
      { $set: { companyId: company._id, stage: 'Applied', currentRound: null, rounds: [], resumeId: resume._id, resumeUrl: '', answers: kept, addedBy: null } },
      { upsert: true, returnDocument: 'after', session, setDefaultsOnInsert: true },
    );
  });
}

export async function withdraw(id, user) {
  const application = await Application.findOneAndUpdate({ openingId: id, studentId: user._id, stage: 'Applied' }, { stage: 'Withdrawn' }, { returnDocument: 'after' });
  if (application) return application;
  if (await Application.exists({ openingId: id, studentId: user._id })) throw conflict('The rounds have started, so ask the placement cell to withdraw you');
  throw notFound('Application');
}

export async function setSaved(id, saved, user) {
  if (!(await CompanyRole.exists({ _id: id }))) throw notFound('Opening');
  await AcademicRecord.findOneAndUpdate({ studentId: user._id }, { [saved ? '$addToSet' : '$pull']: { saved: id } }, { upsert: true, setDefaultsOnInsert: true });
  return { saved };
}

/** A student's applications, newest first, with where each one stands. */
export async function listJourney(user) {
  const applications = await Application.find({ studentId: user._id }).sort({ createdAt: -1 }).populate('companyId', 'name logo placementYear').lean();
  const openings = await CompanyRole.find({ _id: { $in: applications.map((a) => a.openingId) } }).select('originalJobTitle package rounds jobLocation').lean();
  return applications.map(({ companyId, answers, addedBy, __v, ...a }) => ({ ...a, company: companyId, opening: withDefaults(openings.find((o) => o._id.equals(a.openingId))) }));
}

// Placement cell

async function loadOpening(id, session = null) {
  const opening = await CompanyRole.findById(id).session(session);
  if (!opening) throw notFound('Opening');
  return opening;
}

export async function listApplicants(id) {
  await loadOpening(id);
  const applications = await Application.find({ openingId: id }).sort({ createdAt: 1 }).populate('studentId', 'name email department graduationYear').populate('resumeId', 'title fileName').select('-__v').lean();
  const cards = await AcademicRecord.find({ studentId: { $in: applications.map((a) => a.studentId?._id) } }).lean();
  return applications.filter((a) => a.studentId).map(({ studentId: student, ...a }) => {
    const card = cards.find((c) => c.studentId.equals(student._id));
    return { ...a, student, card: card ? { cgpa: card.cgpa, activeBacklogs: card.activeBacklogs, tenthPercent: card.tenthPercent, twelfthPercent: card.twelfthPercent, phone: card.phone, verified: Boolean(card.verifiedAt) } : null };
  });
}

export async function applicantsCsv(id) {
  const [opening, applicants] = await Promise.all([loadOpening(id), listApplicants(id)]);
  const col = (header, value) => ({ header, value });
  const roundOf = (a, round) => a.rounds.find((r) => r.roundId.equals(round._id));
  return toCsv([
    col('Name', (a) => a.student.name), col('Email', (a) => a.student.email), col('Phone', (a) => a.card?.phone), col('Department', (a) => a.student.department),
    col('Graduation year', (a) => a.student.graduationYear), col('CGPA', (a) => a.card?.cgpa), col('Active backlogs', (a) => a.card?.activeBacklogs),
    col('Class 10 %', (a) => a.card?.tenthPercent), col('Class 12 %', (a) => a.card?.twelfthPercent), col('Marks checked', (a) => (a.card?.verified ? 'Yes' : 'No')),
    col('Resume', (a) => a.resumeId?.fileName ?? a.resumeUrl), col('Stage', (a) => a.stage), col('Applied on', (a) => a.createdAt),
    ...opening.rounds.flatMap((r) => [col(`${r.name} attendance`, (a) => roundOf(a, r)?.attendance), col(`${r.name} outcome`, (a) => roundOf(a, r)?.outcome)]),
    ...opening.questions.map((q) => col(q.text, (a) => a.answers.find((x) => x.questionId.equals(q._id))?.answer)),
  ], applicants);
}

/** Adds a student whatever the rules and the deadline say. */
export function addApplicant(id, { email }, actor) {
  return withTransaction(async (session) => {
    const opening = await loadOpening(id, session);
    await lockCompany(opening.companyId, session);
    const student = await User.findOne({ email, role: ROLES.STUDENT, collegeId: currentCollege() }).session(session);
    if (!student) throw notFound('A student with this email');
    const existing = await Application.findOne({ openingId: id, studentId: student._id }).session(session);
    if (existing && existing.stage !== 'Withdrawn') throw conflict(`${student.name} has already applied`);
    const application = existing ?? new Application({ openingId: id, companyId: opening.companyId, studentId: student._id });
    application.set({ stage: 'Applied', currentRound: null, rounds: [], addedBy: actor._id });
    await application.save({ session });
    await audit({ session, actor, action: 'application.add', entityType: 'Application', entity: application, updated: application });
    return application;
  });
}

const entryFor = (application, roundId) => {
  let entry = application.rounds.find((r) => r.roundId.equals(roundId));
  if (!entry) {
    application.rounds.push({ roundId });
    entry = application.rounds.at(-1);
  }
  return entry;
};

const ACTIONS = {
  /** Into a round. The round they were in before counts as cleared. */
  move(application, { roundId }) {
    if (application.currentRound && !application.currentRound.equals(roundId)) entryFor(application, application.currentRound).outcome = 'Cleared';
    application.set({ stage: 'In rounds', currentRound: roundId });
    entryFor(application, roundId).outcome = null;
  },
  attendance(application, { roundId, attendance }) {
    if (!application.rounds.some((r) => r.roundId.equals(roundId))) throw conflict('Move the students into this round before marking attendance');
    entryFor(application, roundId).attendance = attendance;
  },
  stop(application) {
    if (application.currentRound) entryFor(application, application.currentRound).outcome = 'Not cleared';
    application.stage = 'Not selected';
  },
  withdraw(application) { application.stage = 'Withdrawn'; },
  select(application) {
    if (application.currentRound) entryFor(application, application.currentRound).outcome = 'Cleared';
    application.stage = 'Selected';
  },
};

/** One action for many applicants. Either all of them change or none do. */
export function updateApplicants(id, { applicationIds, action, roundId, attendance, package: pay }, actor) {
  return withTransaction(async (session) => {
    const opening = await loadOpening(id, session);
    if (roundId && !opening.rounds.id(roundId)) throw badRequest('This opening does not have that round');
    const applications = await Application.find({ _id: { $in: applicationIds }, openingId: id }).session(session);
    if (applications.length !== new Set(applicationIds).size) throw notFound('One of these applicants');
    if (applications.some((a) => a.stage === 'Selected')) throw conflict('Selected students already have an offer. Change it under Student offers.');
    if (applications.some((a) => a.stage === 'Withdrawn')) throw conflict('Withdrawn students cannot be changed. Add them again first.');
    const offered = pay ?? opening.package;
    if (action === 'select' && (offered === null || offered === undefined)) throw badRequest('Enter the package offered');
    for (const application of applications) {
      ACTIONS[action](application, { roundId, attendance });
      await application.save({ session });
      if (action === 'select') {
        await createOfferIn({ studentId: application.studentId, companyId: opening.companyId, roleId: opening.roleId, package: offered, selectionDate: new Date() }, actor, session);
      }
    }
    await audit({ session, actor, action: `application.${action}`, entityType: 'Application', entity: opening, updated: { opening: opening.originalJobTitle, applicationIds, roundId, attendance } });
    return { updated: applications.length };
  });
}

// Planner

/** Dated things in a season: visits, deadlines, and rounds (students see only rounds of openings they are in). */
export async function planner({ placementYear }, user) {
  const companies = await Company.find({ recruitmentStatus: { $ne: 'Cancelled' }, ...(placementYear && { placementYear }) }).select('name visitDate').lean();
  const byId = new Map(companies.map((c) => [String(c._id), c]));
  const openings = await CompanyRole.find({ companyId: { $in: companies.map((c) => c._id) } }).select('companyId originalJobTitle applicationDeadline acceptsApplications rounds').lean();
  const mine = isStudent(user)
    ? new Set((await Application.find({ studentId: user._id, stage: { $in: [...LIVE, 'Selected'] } }).select('openingId').lean()).map((a) => String(a.openingId)))
    : null;
  const events = companies.map((c) => ({ id: `visit-${c._id}`, kind: 'Visit', at: c.visitDate, allDay: true, title: `${c.name} visits`, companyId: c._id }));
  openings.forEach((o) => {
    const company = byId.get(String(o.companyId)).name;
    const joined = !mine || mine.has(String(o._id));
    if (o.applicationDeadline) events.push({ id: `deadline-${o._id}`, kind: 'Deadline', at: o.applicationDeadline, allDay: true, title: `Last day to apply: ${company}, ${o.originalJobTitle}`, openingId: o._id });
    if (joined) {
      (o.rounds ?? []).filter((r) => r.startsAt).forEach((r) => events.push({
        id: `round-${r._id}`, kind: 'Round', at: r.startsAt, allDay: false, title: `${company}: ${r.name}`, venue: r.venue, link: r.link, openingId: o._id,
      }));
    }
  });
  return events.sort((a, b) => new Date(a.at) - new Date(b.at));
}
