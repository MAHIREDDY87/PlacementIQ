import * as submissionService from '../services/submissionService.js';

export const create = async (req, res) =>
  res.status(201).json(await submissionService.createSubmission(req.valid.body, req.user));
export const listOwn = async (req, res) =>
  res.json({ items: await submissionService.listOwnSubmissions(req.user._id) });
export const list = async (req, res) => res.json(await submissionService.listSubmissions(req.valid.query));
export const review = async (req, res) =>
  res.json(await submissionService.reviewSubmission(req.valid.params.id, req.valid.body, req.user));
