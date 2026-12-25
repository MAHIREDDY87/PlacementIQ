import { Router } from 'express';
import mongoose from 'mongoose';
import { meta } from '../controllers/metaController.js';
import { officialReports } from '../controllers/collegeController.js';
import { authenticate } from '../middleware/auth.js';
import { adminRoutes, collegeRoutes, submissionRoutes } from './adminRoutes.js';
import { analyticsRoutes, exportRoutes } from './analyticsRoutes.js';
import { authRoutes } from './authRoutes.js';
import { bulletinRoutes, diaryRoutes, openingRoutes } from './campusRoutes.js';
import { companyRoleRoutes, companyRoutes, recruitmentRoutes } from './companyRoutes.js';
import { documentRoutes, markRoutes, profileRoutes } from './fileRoutes.js';
import { insightRoutes } from './insightRoutes.js';
import { offerRoutes, resultRoutes, seasonRoutes } from './placementRoutes.js';
import { roleRoutes } from './roleRoutes.js';

export const apiRoutes = Router();

apiRoutes.get('/health', (req, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'database unavailable' });
});
apiRoutes.get('/meta', meta);
apiRoutes.use('/auth', authRoutes);

// Everything below needs a signed-in user.
apiRoutes.use(authenticate);
apiRoutes.use('/companies', companyRoutes);
apiRoutes.use('/roles', roleRoutes);
apiRoutes.use('/company-roles', companyRoleRoutes);
apiRoutes.use('/recruitment', recruitmentRoutes);
apiRoutes.use('/openings', openingRoutes);
apiRoutes.use('/documents', documentRoutes);
apiRoutes.use('/marks', markRoutes);
apiRoutes.use('/profile', profileRoutes);
apiRoutes.use('/bulletins', bulletinRoutes);
apiRoutes.use('/diaries', diaryRoutes);
apiRoutes.use('/seasons', seasonRoutes);
apiRoutes.use('/placement-results', resultRoutes);
apiRoutes.use('/student-offers', offerRoutes);
apiRoutes.use('/insights', insightRoutes);
apiRoutes.use('/analytics', analyticsRoutes);
apiRoutes.use('/exports', exportRoutes);
apiRoutes.use('/submissions', submissionRoutes);
apiRoutes.get('/official-reports', officialReports);
apiRoutes.use('/colleges', collegeRoutes);
apiRoutes.use('/admin', adminRoutes);
