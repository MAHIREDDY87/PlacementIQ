import express, { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as academics from '../services/academicService.js';
import { publicUser } from '../services/authService.js';
import * as files from '../services/studentFileService.js';
import { AppError, forbidden } from '../utils/AppError.js';
import { idParams } from '../validators/common.js';
import * as schema from '../validators/fileValidators.js';

export const requireStudent = (req, res, next) => {
  if (req.user.role !== ROLES.STUDENT) throw forbidden('This is for student accounts');
  next();
};
const byId = validate({ params: idParams });

/** The file is the whole request body. */
const fileBody = (megabytes) => {
  const read = express.raw({ type: 'application/octet-stream', limit: megabytes * 1024 * 1024 });
  return (req, res, next) => read(req, res, (error) => next(error?.type === 'entity.too.large' ? new AppError(413, `Choose a file smaller than ${megabytes} MB`) : error));
};

export const documentRoutes = Router()
  .get('/mine', requireStudent, async (req, res) => res.json({ items: await files.listFiles([req.user._id]) }))
  .post('/', requireStudent, validate({ query: schema.uploadQuery }), fileBody(5), async (req, res) => res.status(201).json(await files.uploadFile(req.valid.query, req.body, req.user)))
  .get('/:id/download', byId, async (req, res) => {
    const file = await files.readFile(req.valid.params.id, req.user);
    res.attachment(file.fileName).type(file.contentType).send(file.data);
  })
  .put('/:id/primary', requireStudent, byId, async (req, res) => { await files.setPrimary(req.valid.params.id, req.user); res.status(204).end(); })
  .delete('/:id', requireStudent, byId, async (req, res) => { await files.removeFile(req.valid.params.id, req.user); res.status(204).end(); });

export const profileRoutes = Router()
  .put('/photo', fileBody(2), async (req, res) => res.json({ user: await publicUser(await files.savePhoto(req.body, req.user)) }))
  .delete('/photo', async (req, res) => res.json({ user: await publicUser(await files.removePhoto(req.user)) }))
  .get('/photo/:id', byId, async (req, res) => {
    const { photo, photoType } = await files.readPhoto(req.valid.params.id, req.user);
    res.type(photoType).send(photo);
  });

export const markRoutes = Router()
  .get('/mine', requireStudent, async (req, res) => res.json(await academics.getOwnMarks(req.user)))
  .put('/mine', requireStudent, validate({ body: schema.marksBody }), async (req, res) => res.json(await academics.saveOwnMarks(req.valid.body, req.user)))
  .put('/mine/course', requireStudent, validate({ body: schema.courseBody }), async (req, res) => res.json(await academics.saveCourse(req.valid.body, req.user)))
  .put('/mine/educations', requireStudent, validate({ body: schema.educationBody }), async (req, res) => res.json(await academics.saveEducation(req.valid.body, req.user)))
  .delete('/mine/educations/:id', requireStudent, byId, async (req, res) => res.json(await academics.removeEducation(req.valid.params.id, req.user)))
  .put('/mine/gaps', requireStudent, validate({ body: schema.gapBody }), async (req, res) => res.json(await academics.saveGap(req.valid.body, req.user)))
  .delete('/mine/gaps/:id', requireStudent, byId, async (req, res) => res.json(await academics.removeGap(req.valid.params.id, req.user)))
  .get('/', requireAdmin, validate({ query: schema.listMarksQuery }), async (req, res) => res.json(await academics.listStudents(req.valid.query)))
  .put('/:id', requireAdmin, validate({ params: idParams, body: schema.reviewMarksBody }), async (req, res) => res.json(await academics.reviewMarks(req.valid.params.id, req.valid.body, req.user)));
