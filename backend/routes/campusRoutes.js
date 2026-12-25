import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as bulletins from '../services/bulletinService.js';
import * as cards from '../services/careerCardService.js';
import * as diaries from '../services/diaryService.js';
import * as openings from '../services/openingService.js';
import { forbidden } from '../utils/AppError.js';
import * as schema from '../validators/campusValidators.js';
import { idParams, seasonQuery } from '../validators/common.js';

const requireStudent = (req, res, next) => {
  if (req.user.role !== ROLES.STUDENT) throw forbidden('This is for student accounts');
  next();
};
const id = (req) => req.valid.params.id;
const byId = validate({ params: idParams });
const withBody = (body) => validate({ params: idParams, body });

export const openingRoutes = Router()
  .get('/', validate({ query: schema.listOpeningsQuery }), async (req, res) => res.json(await openings.listOpenings(req.valid.query, req.user)))
  .get('/journey', requireStudent, async (req, res) => res.json({ items: await openings.listJourney(req.user) }))
  .get('/for-you', requireStudent, validate({ query: schema.forYouQuery }), async (req, res) => res.json(await openings.forYou(req.valid.query, req.user)))
  .get('/planner', validate({ query: seasonQuery }), async (req, res) => res.json({ items: await openings.planner(req.valid.query, req.user) }))
  .get('/:id', byId, async (req, res) => res.json(await openings.getOpening(id(req), req.user)))
  .post('/:id/apply', requireStudent, withBody(schema.applyBody), async (req, res) => res.status(201).json(await openings.apply(id(req), req.valid.body, req.user)))
  .post('/:id/withdraw', requireStudent, byId, async (req, res) => res.json(await openings.withdraw(id(req), req.user)))
  .put('/:id/saved', requireStudent, withBody(schema.saveBody), async (req, res) => res.json(await openings.setSaved(id(req), req.valid.body.saved, req.user)))
  .get('/:id/applicants', requireAdmin, byId, async (req, res) => res.json({ items: await openings.listApplicants(id(req)) }))
  .get('/:id/applicants.csv', requireAdmin, byId, async (req, res) => res.attachment('placementiq-applicants.csv').type('text/csv').send(await openings.applicantsCsv(id(req))))
  .post('/:id/applicants', requireAdmin, withBody(schema.addApplicantBody), async (req, res) => res.status(201).json(await openings.addApplicant(id(req), req.valid.body, req.user)))
  .put('/:id/applicants', requireAdmin, withBody(schema.applicantsBody), async (req, res) => res.json(await openings.updateApplicants(id(req), req.valid.body, req.user)));

export const careerCardRoutes = Router()
  .get('/mine', requireStudent, async (req, res) => res.json(await cards.getOwnCard(req.user)))
  .put('/mine', requireStudent, validate({ body: schema.careerCardBody }), async (req, res) => res.json(await cards.saveOwnCard(req.valid.body, req.user)))
  .get('/', requireAdmin, validate({ query: schema.listCardsQuery }), async (req, res) => res.json(await cards.listCards(req.valid.query)))
  .put('/:id', requireAdmin, withBody(schema.reviewCardBody), async (req, res) => res.json(await cards.reviewCard(id(req), req.valid.body, req.user)));

export const bulletinRoutes = Router()
  .get('/', validate({ query: schema.pageQuery }), async (req, res) => res.json(await bulletins.listBulletins(req.valid.query, req.user)))
  .get('/unread', async (req, res) => res.json(await bulletins.unreadCount(req.user)))
  .post('/seen', async (req, res) => { await bulletins.markSeen(req.user); res.status(204).end(); })
  .post('/', requireAdmin, validate({ body: schema.createBulletinBody }), async (req, res) => res.status(201).json(await bulletins.createBulletin(req.valid.body, req.user)))
  .put('/:id', requireAdmin, withBody(schema.updateBulletinBody), async (req, res) => res.json(await bulletins.updateBulletin(id(req), req.valid.body, req.user)))
  .delete('/:id', requireAdmin, byId, async (req, res) => { await bulletins.deleteBulletin(id(req)); res.status(204).end(); })
  .post('/:id/answer', requireStudent, withBody(schema.answerBody), async (req, res) => res.json(await bulletins.answer(id(req), req.valid.body.choice, req.user)));

export const diaryRoutes = Router()
  .get('/', validate({ query: schema.listDiariesQuery }), async (req, res) => res.json(await diaries.listDiaries(req.valid.query, req.user)))
  .post('/', requireStudent, validate({ body: schema.createDiaryBody }), async (req, res) => res.status(201).json(await diaries.createDiary(req.valid.body, req.user)))
  .put('/:id/review', requireAdmin, withBody(schema.reviewDiaryBody), async (req, res) => res.json(await diaries.reviewDiary(id(req), req.valid.body.status)))
  .delete('/:id', byId, async (req, res) => { await diaries.deleteDiary(id(req), req.user); res.status(204).end(); });
