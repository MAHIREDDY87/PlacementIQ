import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter, checkOrigin, rejectMongoOperators } from './middleware/security.js';
import { serveSite, sitePolicy } from './middleware/site.js';
import { apiRoutes } from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.trustProxy);
  app.set('query parser', 'simple');
  app.disable('x-powered-by');
  app.use(helmet(env.serveFrontend ? sitePolicy : {}));
  app.use(cors({ origin: env.clientOrigins, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', (req, res, next) => {
    // Responses depend on who is signed in, so shared caches must not keep them.
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  app.use('/api', apiLimiter, checkOrigin, rejectMongoOperators, apiRoutes);
  if (env.serveFrontend) serveSite(app);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
