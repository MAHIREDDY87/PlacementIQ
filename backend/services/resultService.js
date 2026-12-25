import { Company, CompanyRole, PlacementResult } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { lockCompany } from './locks.js';

const known = (v) => v !== null && v !== undefined;

/** Checks that hold even for drafts: numbers may be missing, but not contradictory. */
async function assertConsistent(result, session) {
  const { totalRegistered: reg, totalParticipated: part, totalSelected: sel } = result;
  if (known(reg) && known(part) && part > reg) throw badRequest('Participating students cannot exceed registered students');
  if (known(part) && known(sel) && sel > part) throw badRequest('Selected students cannot exceed participating students');
  if (known(reg) && known(sel) && sel > reg) throw badRequest('Selected students cannot exceed registered students');

  const salaries = [result, ...result.roleResults];
  if (salaries.some((s) => known(s.highestPackage) && known(s.averagePackage) && s.averagePackage > s.highestPackage)) {
    throw badRequest('Average package cannot exceed the highest package');
  }
  if (known(result.highestPackage) && result.roleResults.some((r) => known(r.highestPackage) && r.highestPackage > result.highestPackage)) {
    throw badRequest("A role's highest package exceeds the company's highest package");
  }

  const roleIds = result.roleResults.map((r) => String(r.roleId));
  if (new Set(roleIds).size !== roleIds.length) throw badRequest('Each role can appear only once in the results');
  const offered = new Set((await CompanyRole.distinct('roleId', { companyId: result.companyId }).session(session)).map(String));
  if (roleIds.some((id) => !offered.has(id))) throw badRequest('Results include a role this company did not offer');
}

/** Extra checks before results may be verified, published or corrected. */
function assertComplete(result) {
  if (!known(result.totalSelected)) throw badRequest('Enter the total number of selected students first');
  if (!result.roleResults.length) throw badRequest('Enter role-wise selection counts first');
  const sum = result.roleResults.reduce((total, r) => total + r.selectedCount, 0);
  if (sum !== result.totalSelected) {
    throw badRequest(`Role-wise selections add up to ${sum}, but total selected is ${result.totalSelected}`);
  }
  if (result.departmentResults.length) {
    const byDepartment = result.departmentResults.reduce((total, d) => total + d.selectedCount, 0);
    if (byDepartment !== result.totalSelected) {
      throw badRequest(`Department-wise selections add up to ${byDepartment}, but total selected is ${result.totalSelected}`);
    }
  }
}

async function loadLocked(id, session) {
  const result = await PlacementResult.findById(id).session(session);
  if (!result) throw notFound('Placement result');
  const company = await lockCompany(result.companyId, session);
  return { result, company };
}

const populateFor = (admin) => [
  { path: 'companyId', select: 'name logo companyType placementYear recruitmentStatus visitDate' },
  { path: 'roleResults.roleId', select: 'roleName category' },
  ...(admin ? [{ path: 'verifiedBy', select: 'name' }] : []),
];
const selectFor = (admin) => (admin ? '-__v' : '-__v -verifiedBy');

export async function listResults({ page, limit, sort, search, placementYear, status }, { admin }) {
  const filter = {};
  if (placementYear) filter.placementYear = placementYear;
  if (search) filter.companyId = { $in: await Company.distinct('_id', { name: searchRegex(search) }) };
  if (!admin) filter.status = 'Published';
  else if (status) filter.status = status;
  return paginate(PlacementResult, filter, {
    page, limit, sort: parseSort(sort), select: selectFor(admin), populate: populateFor(admin),
  });
}

export async function getResultByCompany(companyId, { admin }) {
  const result = await PlacementResult.findOne({ companyId, ...(!admin && { status: 'Published' }) })
    .select(selectFor(admin))
    .populate(populateFor(admin))
    .lean();
  if (!result) throw notFound('Published result');
  return result;
}

export function createResult(data, actor) {
  return withTransaction(async (session) => {
    const company = await lockCompany(data.companyId, session);
    if (company.recruitmentStatus !== 'Results Pending') {
      throw conflict('Move the company to Results Pending before entering results');
    }
    if (await PlacementResult.exists({ companyId: company._id }).session(session)) {
      throw conflict('Results already exist for this company. Edit them instead.');
    }
    const result = new PlacementResult({ ...data, placementYear: company.placementYear, status: 'Draft' });
    await assertConsistent(result, session);
    await result.save({ session });
    await audit({ session, actor, action: 'result.create', entityType: 'PlacementResult', entity: result, updated: result });
    return result;
  });
}

export function updateResult(id, { correctionReason, ...data }, actor) {
  return withTransaction(async (session) => {
    const { result } = await loadLocked(id, session);
    const previous = result.toObject();
    const published = result.status === 'Published';
    if (published && !correctionReason) {
      throw badRequest('Give a reason when correcting published results', [
        { field: 'correctionReason', message: 'A reason is required' },
      ]);
    }
    result.set(data);
    await assertConsistent(result, session);
    if (published) {
      // Corrections stay public, so they must pass the same checks as a first publication.
      assertComplete(result);
      result.verifiedBy = actor._id;
      result.verifiedAt = new Date();
    } else {
      // Any edit invalidates an earlier verification.
      Object.assign(result, { status: 'Draft', verifiedBy: null, verifiedAt: null });
    }
    await result.save({ session });
    await audit({
      session, actor, action: published ? 'result.correct' : 'result.update',
      entityType: 'PlacementResult', entity: result, previous, updated: result, reason: correctionReason,
    });
    return result;
  });
}

export function verifyResult(id, actor) {
  return withTransaction(async (session) => {
    const { result } = await loadLocked(id, session);
    if (result.status !== 'Draft') throw conflict(`These results are already ${result.status.toLowerCase()}`);
    const previous = result.toObject();
    await assertConsistent(result, session);
    assertComplete(result);
    Object.assign(result, { status: 'Verified', verifiedBy: actor._id, verifiedAt: new Date() });
    await result.save({ session });
    await audit({ session, actor, action: 'result.verify', entityType: 'PlacementResult', entity: result, previous, updated: result });
    return result;
  });
}

export function publishResult(id, actor) {
  return withTransaction(async (session) => {
    const { result, company } = await loadLocked(id, session);
    if (result.status === 'Published') throw conflict('These results are already published');
    if (result.status !== 'Verified') throw conflict('Verify the results before publishing them');
    if (company.recruitmentStatus !== 'Results Pending') {
      throw conflict('The company must be in Results Pending to publish results');
    }
    const previous = result.toObject();
    const now = new Date();
    Object.assign(result, {
      status: 'Published',
      resultsPublishedAt: now,
      recruitmentCompletedAt: result.recruitmentCompletedAt ?? now,
    });
    company.recruitmentStatus = 'Completed';
    await result.save({ session });
    await company.save({ session });
    await audit({ session, actor, action: 'result.publish', entityType: 'PlacementResult', entity: result, previous, updated: result });
    return result;
  });
}

export function unpublishResult(id, reason, actor) {
  return withTransaction(async (session) => {
    const { result, company } = await loadLocked(id, session);
    if (result.status !== 'Published') throw conflict('These results are not published');
    const previous = result.toObject();
    Object.assign(result, { status: 'Draft', resultsPublishedAt: null, verifiedBy: null, verifiedAt: null });
    company.recruitmentStatus = 'Results Pending';
    await result.save({ session });
    await company.save({ session });
    await audit({ session, actor, action: 'result.unpublish', entityType: 'PlacementResult', entity: result, previous, updated: result, reason });
    return result;
  });
}
