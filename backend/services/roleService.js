import { CompanyRole, PlacementResult, Role, StudentOffer } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { STANDARD_ROLES } from '../config/standardRoles.js';
import { conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { normalize, searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { lockRole } from './locks.js';

/** A title may belong to only one role, otherwise alias mapping would be ambiguous. */
async function assertNamesFree(role, session) {
  const keys = [normalize(role.roleName), ...role.aliases.map(normalize)].filter(Boolean);
  const clash = await Role.findOne({
    _id: { $ne: role._id },
    $or: [{ normalizedName: { $in: keys } }, { normalizedAliases: { $in: keys } }],
  }).session(session);
  if (clash) throw conflict(`This name or alias is already used by the role "${clash.roleName}"`);
}

/** Reuses the existing spelling of a category so "software engineering" does not split it. */
async function canonicalCategory(category, session) {
  const categories = await Role.distinct('category').session(session);
  return categories.find((c) => normalize(c) === normalize(category)) ?? category;
}

/** Adds the standard job roles the current college does not have yet. */
export async function ensureRoles(session = null) {
  const existing = new Set(await Role.distinct('normalizedName').session(session));
  const missing = STANDARD_ROLES.filter(([roleName]) => !existing.has(normalize(roleName))).map(
    ([roleName, category, aliases, requiredSkills]) => ({
      roleName, category, aliases, requiredSkills, description: `${roleName} positions, whatever title the company uses.`,
    }),
  );
  if (missing.length) await Role.create(missing, { session, ordered: true });
  return new Map((await Role.find().session(session)).map((r) => [r.roleName, r._id]));
}

export async function listRoles({ page, limit, sort, search, category }) {
  const filter = {};
  if (category) filter.category = category;
  if (search) {
    const rx = searchRegex(search);
    filter.$or = [{ roleName: rx }, { aliases: rx }, { category: rx }, { requiredSkills: rx }];
  }
  const [result, categories] = await Promise.all([
    paginate(Role, filter, { page, limit, sort: parseSort(sort), select: '-normalizedName -normalizedAliases -__v' }),
    Role.distinct('category'),
  ]);
  return { ...result, categories: categories.sort() };
}

export async function getRole(id) {
  const role = await Role.findById(id).select('-normalizedName -normalizedAliases -__v').lean();
  if (!role) throw notFound('Role');
  return role;
}

export const createRole = (data, actor) => withTransaction((session) => createRoleIn(data, actor, session));

/** For use inside a transaction that is already open. */
export async function createRoleIn(data, actor, session) {
  const role = new Role({ aliases: [], ...data, category: await canonicalCategory(data.category, session) });
  await assertNamesFree(role, session);
  await role.save({ session });
  await audit({ session, actor, action: 'role.create', entityType: 'Role', entity: role, updated: role });
  return role;
}

export function updateRole(id, data, actor) {
  return withTransaction(async (session) => {
    const role = await lockRole(id, session);
    const previous = role.toObject();
    role.set(data);
    if (data.category) role.category = await canonicalCategory(data.category, session);
    await assertNamesFree(role, session);
    await role.save({ session });
    await audit({ session, actor, action: 'role.update', entityType: 'Role', entity: role, previous, updated: role });
    return role;
  });
}

export function deleteRole(id, actor) {
  return withTransaction(async (session) => {
    const role = await lockRole(id, session);
    const used =
      (await CompanyRole.exists({ roleId: id }).session(session)) ||
      (await StudentOffer.exists({ roleId: id }).session(session)) ||
      (await PlacementResult.exists({ 'roleResults.roleId': id }).session(session));
    if (used) throw conflict('Companies, results or offers use this role, so it cannot be deleted');
    await role.deleteOne({ session });
    await audit({ session, actor, action: 'role.delete', entityType: 'Role', entity: role, previous: role });
  });
}
