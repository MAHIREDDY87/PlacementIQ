import * as seasonService from '../services/seasonService.js';

export const list = async (req, res) => res.json({ items: await seasonService.listSeasons() });
export const create = async (req, res) => res.status(201).json(await seasonService.createSeason(req.valid.body, req.user));
export const update = async (req, res) =>
  res.json(await seasonService.updateSeason(req.valid.params.id, req.valid.body, req.user));
export async function remove(req, res) {
  await seasonService.deleteSeason(req.valid.params.id, req.user);
  res.status(204).end();
}
