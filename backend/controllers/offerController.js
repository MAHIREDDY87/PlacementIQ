import * as offerService from '../services/offerService.js';

export const list = async (req, res) => res.json(await offerService.listOffers(req.valid.query));
export const listOwn = async (req, res) => res.json({ items: await offerService.listOwnOffers(req.user._id) });
export const reply = async (req, res) => res.json(await offerService.replyToOffer(req.valid.params.id, req.valid.body, req.user));
export const create = async (req, res) => res.status(201).json(await offerService.createOffer(req.valid.body, req.user));
export const update = async (req, res) =>
  res.json(await offerService.updateOffer(req.valid.params.id, req.valid.body, req.user));
export async function remove(req, res) {
  await offerService.deleteOffer(req.valid.params.id, req.user);
  res.status(204).end();
}
