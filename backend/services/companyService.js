import { Application, Company, CompanyRole, PlacementResult, StudentOffer } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { normalize, searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { lockCompany, lockRole } from './locks.js';
import { assertSeasonExists } from './seasonService.js';

const PUBLIC_FIELDS = '-normalizedName -createdBy -__v';
const selectFor = (admin) => (admin ? PUBLIC_FIELDS : `${PUBLIC_FIELDS} -notes`);

/** Adds role names and, when published, the official result totals. Drafts are never merged in. */
async function decorate(companies) {
  const ids = companies.map((c) => c._id);
  const [associations, results] = await Promise.all([
    CompanyRole.find({ companyId: { $in: ids } }).populate('roleId', 'roleName category').lean(),
    PlacementResult.find({ companyId: { $in: ids }, status: 'Published' }).lean(),
  ]);
  return companies.map((company) => {
    const roles = new Map();
    associations
      .filter((a) => a.companyId.equals(company._id) && a.roleId)
      .forEach((a) => roles.set(String(a.roleId._id), { id: a.roleId._id, name: a.roleId.roleName }));
    const result = results.find((r) => r.companyId.equals(company._id));
    return {
      ...company,
      roles: [...roles.values()].sort((a, b) => a.name.localeCompare(b.name)),
      rolesOffered: roles.size,
      registered: result?.totalRegistered ?? company.registeredCount ?? null,
      participated: result?.totalParticipated ?? company.participatedCount ?? null,
      selected: result?.totalSelected ?? null,
    };
  });
}

export async function listCompanies(query, { admin }) {
  const { page, limit, sort, search, placementYear, companyType, recruitmentStatus, roleId } = query;
  const filter = {};
  if (placementYear) filter.placementYear = placementYear;
  if (companyType) filter.companyType = companyType;
  if (recruitmentStatus) filter.recruitmentStatus = recruitmentStatus;
  if (roleId) filter._id = { $in: await CompanyRole.distinct('companyId', { roleId }) };
  if (search) filter.$or = [{ name: searchRegex(search) }, { location: searchRegex(search) }];
  const parsed = parseSort(sort);
  // Sort on the normalized name so capitalisation does not affect the order.
  const dbSort = 'name' in parsed ? { normalizedName: parsed.name } : parsed;
  const result = await paginate(Company, filter, { page, limit, sort: dbSort, select: selectFor(admin) });
  return { ...result, items: await decorate(result.items) };
}

export async function getCompany(id, { admin }) {
  const company = await Company.findById(id).select(selectFor(admin)).lean();
  if (!company) throw notFound('Company');
  const [decorated] = await decorate([company]);
  const [associations, seasons] = await Promise.all([
    CompanyRole.find({ companyId: id })
      .select(`-normalizedJobTitle -__v${admin ? '' : ' -rounds.link'}`)
      .populate('roleId', 'roleName category')
      .sort({ originalJobTitle: 1 })
      .lean(),
    Company.find({ normalizedName: normalize(company.name), _id: { $ne: id } })
      .select('placementYear recruitmentStatus visitDate')
      .sort({ placementYear: -1 })
      .lean(),
  ]);
  return { ...decorated, associations, otherSeasons: seasons };
}

/** Rules for moving a drive between statuses, shared by the company form and the tracker. */
async function assertStatusChange(company, next, session) {
  if (next === company.recruitmentStatus) return;
  const published = await PlacementResult.exists({ companyId: company._id, status: 'Published' }).session(session);
  if (next === 'Completed' && !published) {
    throw conflict('A drive becomes Completed when its verified results are published. Use Results Pending until then.');
  }
  if (next !== 'Completed' && published) {
    throw conflict('Results are published for this company. Unpublish them before changing the status.');
  }
  if (['Upcoming', 'Cancelled'].includes(next) && (await StudentOffer.exists({ companyId: company._id }).session(session))) {
    throw conflict(`Student offers exist for this company, so it cannot be marked ${next}`);
  }
}

async function assertNotDuplicate({ _id, name, placementYear }, session) {
  const duplicate = await Company.exists({
    normalizedName: normalize(name),
    placementYear,
    ...(_id && { _id: { $ne: _id } }),
  }).session(session);
  if (duplicate) throw conflict(`${name} is already listed for ${placementYear}`);
}

// The `In` versions run inside a transaction that is already open, for imports.
export async function createCompanyIn({ roles = [], ...data }, actor, session) {
  if (data.recruitmentStatus === 'Completed') {
    throw badRequest('A new company cannot start as Completed. Publish its results to complete it.');
  }
  await assertSeasonExists(data.placementYear, session);
  await assertNotDuplicate(data, session);
  const [company] = await Company.create([{ ...data, createdBy: actor._id }], { session });
  await audit({ session, actor, action: 'company.create', entityType: 'Company', entity: company, updated: company });
  for (const role of roles) await insertAssociation({ ...role, companyId: company._id }, actor, session);
  return company;
}

export const createCompany = (data, actor) => withTransaction((session) => createCompanyIn(data, actor, session));

export async function updateCompanyIn(id, data, actor, session) {
  const company = await lockCompany(id, session);
  const previous = company.toObject();
  if (data.recruitmentStatus) await assertStatusChange(company, data.recruitmentStatus, session);
  if (data.placementYear && data.placementYear !== company.placementYear) {
    await assertSeasonExists(data.placementYear, session);
    const linked =
      (await PlacementResult.exists({ companyId: id }).session(session)) ||
      (await StudentOffer.exists({ companyId: id }).session(session));
    if (linked) throw conflict('Results or offers exist for this company, so its season cannot be changed');
  }
  company.set(data);
  // A checked record whose facts change needs checking again, unless the admin says otherwise.
  if (!data.verification && previous.verification === 'Verified' && (company.isModified('visitDate') || company.isModified('name'))) {
    company.verification = 'Pending verification';
  }
  await assertNotDuplicate(company, session);
  await company.save({ session });
  await audit({ session, actor, action: 'company.update', entityType: 'Company', entity: company, previous, updated: company });
  return company;
}

export const updateCompany = (id, data, actor) => withTransaction((session) => updateCompanyIn(id, data, actor, session));

export function updateRecruitment(id, data, actor) {
  return withTransaction(async (session) => {
    const company = await lockCompany(id, session);
    const previous = company.toObject();
    if (data.recruitmentStatus) await assertStatusChange(company, data.recruitmentStatus, session);
    company.set(data);
    if (company.registeredCount !== null && company.participatedCount > company.registeredCount) {
      throw badRequest('Participating students cannot exceed registered students');
    }
    await company.save({ session });
    await audit({ session, actor, action: 'recruitment.update', entityType: 'Company', entity: company, previous, updated: company });
    return company;
  });
}

/**
 * Official history is never deleted by accident: a company with results past the draft stage or
 * with offers is refused. Otherwise its associations and draft go with it in one transaction.
 */
export function deleteCompany(id, actor) {
  return withTransaction(async (session) => {
    const company = await lockCompany(id, session);
    const offers = await StudentOffer.countDocuments({ companyId: id }).session(session);
    const results = await PlacementResult.countDocuments({ companyId: id, status: { $ne: 'Draft' } }).session(session);
    if (offers || results) {
      throw conflict('This company has placement results or student offers. Remove those first, or keep it for the record.', { offers, results });
    }
    if (await Application.exists({ companyId: id }).session(session)) throw conflict('Students have applied to this company. Mark it Cancelled instead, so their record is kept.');
    const roles = await CompanyRole.deleteMany({ companyId: id }, { session });
    const drafts = await PlacementResult.deleteMany({ companyId: id }, { session });
    await company.deleteOne({ session });
    await audit({
      session, actor, action: 'company.delete', entityType: 'Company', entity: company, previous: company,
      reason: `Also removed ${roles.deletedCount} role association(s) and ${drafts.deletedCount} draft result(s)`,
    });
  });
}

// Company-role associations

async function assertAssociationFree(association, session) {
  const duplicate = await CompanyRole.exists({
    _id: { $ne: association._id },
    companyId: association.companyId,
    roleId: association.roleId,
    normalizedJobTitle: normalize(association.originalJobTitle),
  }).session(session);
  if (duplicate) throw conflict(`"${association.originalJobTitle}" is already linked to this role for this company`);
}

async function insertAssociation(data, actor, session) {
  await lockRole(data.roleId, session);
  const association = new CompanyRole(data);
  await assertAssociationFree(association, session);
  await association.save({ session });
  await audit({ session, actor, action: 'companyRole.create', entityType: 'CompanyRole', entity: association, updated: association });
  return association;
}

/** Results and offers point at company + role, so the last matching association must stay. */
async function assertRoleNotNeeded(association, session) {
  const { companyId, roleId, _id } = association;
  if (await CompanyRole.exists({ companyId, roleId, _id: { $ne: _id } }).session(session)) return;
  const used =
    (await StudentOffer.exists({ companyId, roleId }).session(session)) ||
    (await PlacementResult.exists({ companyId, 'roleResults.roleId': roleId }).session(session));
  if (used) throw conflict('Results or student offers use this role for this company, so it cannot be removed or changed');
}

export function listAssociations({ page, limit, sort, companyId, roleId }, { admin }) {
  return paginate(CompanyRole, { ...(companyId && { companyId }), ...(roleId && { roleId }) }, {
    page, limit, sort: parseSort(sort),
    select: `-normalizedJobTitle -__v${admin ? '' : ' -rounds.link'}`,
    populate: [
      { path: 'companyId', select: 'name placementYear recruitmentStatus' },
      { path: 'roleId', select: 'roleName category' },
    ],
  });
}

export async function createAssociationIn(data, actor, session) {
  await lockCompany(data.companyId, session);
  return insertAssociation(data, actor, session);
}

export const createAssociation = (data, actor) => withTransaction((session) => createAssociationIn(data, actor, session));

async function loadAssociation(id, session) {
  const association = await CompanyRole.findById(id).session(session);
  if (!association) throw notFound('Company role');
  await lockCompany(association.companyId, session);
  return association;
}

/** A round that applicants have reached stays, or their progress would point at nothing. */
async function assertRoundsKept(association, rounds, session) {
  const kept = new Set(rounds.map((r) => r._id && String(r._id)));
  const removed = association.rounds.map((r) => r._id).filter((round) => !kept.has(String(round)));
  if (removed.length && (await Application.exists({ openingId: association._id, 'rounds.roundId': { $in: removed } }).session(session))) {
    throw conflict('Applicants have already reached a round you removed. Rename it instead.');
  }
}

export const updateAssociation = (id, data, actor) => withTransaction((session) => updateAssociationIn(id, data, actor, session));

export async function updateAssociationIn(id, data, actor, session) {
  const association = await loadAssociation(id, session);
  if (data.rounds) await assertRoundsKept(association, data.rounds, session);
  const previous = association.toObject();
  if (data.roleId && data.roleId !== String(association.roleId)) {
    await lockRole(data.roleId, session);
    await assertRoleNotNeeded(association, session);
  }
  association.set(data);
  await assertAssociationFree(association, session);
  await association.save({ session });
  await audit({ session, actor, action: 'companyRole.update', entityType: 'CompanyRole', entity: association, previous, updated: association });
  return association;
}

export function deleteAssociation(id, actor) {
  return withTransaction(async (session) => {
    const association = await loadAssociation(id, session);
    if (await Application.exists({ openingId: id }).session(session)) throw conflict('Students have applied to this opening, so it cannot be removed. Stop accepting applications instead.');
    await assertRoleNotNeeded(association, session);
    await association.deleteOne({ session });
    await audit({ session, actor, action: 'companyRole.delete', entityType: 'CompanyRole', entity: association, previous: association });
  });
}
