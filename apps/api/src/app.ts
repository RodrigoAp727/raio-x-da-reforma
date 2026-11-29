import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './env';
import { errorHandler, HttpError } from './http';
import { requireAuth } from './auth/middleware';
import { authRouter } from './routes/auth';
import { clientsRouter } from './routes/clients';
import { entriesRouter } from './routes/entries';
import { dashboardRouter } from './routes/dashboard';
import { settingsRouter } from './routes/settings';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/clients/:clientId/entries', requireAuth, entriesRouter);
  app.use('/api/clients', requireAuth, clientsRouter);
  app.use('/api/dashboard', requireAuth, dashboardRouter);
  app.use('/api/settings', requireAuth, settingsRouter);

  app.use('/api', () => {
    throw new HttpError(404, 'Rota não encontrada');
  });
  app.use(errorHandler);
  return app;
}
