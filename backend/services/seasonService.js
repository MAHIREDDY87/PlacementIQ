import { Company, PlacementSeason } from '../models/index.js';
import { withTransaction } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { audit } from './auditService.js';

export const listSeasons = () => PlacementSeason.find().sort({ name: -1 }).lean();

export async function assertSeasonExists(name, session = null) {
  if (!(await PlacementSeason.exists({ name }).session(session))) {
    throw badRequest(`Placement season ${name} does not exist. Create it first.`);
  }
}

const assertDates = (season) => {
  if (season.endDate <= season.startDate) throw badRequest('End date must be after the start date');
};

const deactivateOthers = (season, session) =>
  season.isActive
    ? PlacementSeason.updateMany({ _id: { $ne: season._id }, isActive: true }, { isActive: false }, { session })
    : null;

export function createSeason(data, actor) {
  assertDates(data);
  return withTransaction(async (session) => {
    if (await PlacementSeason.exists({ name: data.name }).session(session)) {
      throw conflict(`Season ${data.name} already exists`);
    }
    const [season] = await PlacementSeason.create([data], { session });
    await deactivateOthers(season, session);
    await audit({ session, actor, action: 'season.create', entityType: 'PlacementSeason', entity: season, updated: season });
    return season;
  });
}

export function updateSeason(id, data, actor) {
  return withTransaction(async (session) => {
    const season = await PlacementSeason.findById(id).session(session);
    if (!season) throw notFound('Season');
    const previous = season.toObject();
    if (data.name && data.name !== season.name && (await Company.exists({ placementYear: season.name }).session(session))) {
      throw conflict('This season already has companies, so it cannot be renamed');
    }
    season.set(data);
    assertDates(season);
    await season.save({ session });
    await deactivateOthers(season, session);
    await audit({ session, actor, action: 'season.update', entityType: 'PlacementSeason', entity: season, previous, updated: season });
    return season;
  });
}

export function deleteSeason(id, actor) {
  return withTransaction(async (session) => {
    const season = await PlacementSeason.findById(id).session(session);
    if (!season) throw notFound('Season');
    if (await Company.exists({ placementYear: season.name }).session(session)) {
      throw conflict('This season has companies, so it cannot be deleted');
    }
    await season.deleteOne({ session });
    await audit({ session, actor, action: 'season.delete', entityType: 'PlacementSeason', entity: season, previous: season });
  });
}
