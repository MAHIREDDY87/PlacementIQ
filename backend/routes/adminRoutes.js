import { Router } from 'express';
import * as admin from '../controllers/adminController.js';
import * as submissions from '../controllers/submissionController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as schema from '../validators/adminValidators.js';
import { idParams } from '../validators/common.js';

export const adminRoutes = Router()
  .use(requireAdmin)
  .get('/users', validate({ query: schema.listUsersQuery }), admin.listUsers)
  .post('/users', validate({ body: schema.createUserBody }), admin.createUser)
  .put('/users/:id', validate({ params: idParams, body: schema.updateUserBody }), admin.updateUser)
  .delete('/users/:id', validate({ params: idParams }), admin.removeUser)
  .get('/submissions', validate({ query: schema.listSubmissionsQuery }), submissions.list)
  .put('/submissions/:id/review', validate({ params: idParams, body: schema.reviewSubmissionBody }), submissions.review)
  .get('/audit-logs', validate({ query: schema.listAuditQuery }), admin.auditLogs)
  .get('/settings', admin.getSettings)
  .put('/settings', validate({ body: schema.settingsBody }), admin.saveSettings);

export const submissionRoutes = Router()
  .get('/mine', submissions.listOwn)
  .post('/', validate({ body: schema.createSubmissionBody }), submissions.create);
