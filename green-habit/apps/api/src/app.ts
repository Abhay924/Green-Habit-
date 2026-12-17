import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { db } from './config/db';
import { openApiSpec } from './config/openapi';
import { logger } from './common/logger';
import { requestIdMiddleware } from './common/middleware/requestId';
import { errorHandler } from './common/middleware/errorHandler';
import { sendSuccess } from './common/http/apiResponse';

import { identityRouter } from './modules/identity/identity.routes';
import { habitRouter } from './modules/habits/habit.routes';
import { walletRouter } from './modules/wallet/wallet.routes';
import { challengeRouter } from './modules/challenges/challenge.routes';
import { civicRouter } from './modules/civic/civic.routes';
import { environmentRouter } from './modules/environment/environment.routes';
import { iotRouter } from './modules/iot/iot.routes';
import { aiRouter } from './modules/ai/ai.routes';
import { esgRouter } from './modules/esg/esg.routes';
import { organizationRouter } from './modules/organizations/organization.routes';
import { developerRouter } from './modules/developer/developer.routes';

let totalRequests = 0;

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(','), credentials: true }));
  app.use(express.json({ limit: '5mb' }));
  app.use(requestIdMiddleware);
  app.use((_req, _res, next) => {
    totalRequests++;
    next();
  });
  app.use(pinoHttp({ logger }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  const v1 = express.Router();

  v1.get('/health', async (_req, res) => {
    let dbOk = false;
    try {
      await db.query('SELECT 1');
      dbOk = true;
    } catch {
      dbOk = false;
    }
    return sendSuccess(res, { status: dbOk ? 'ok' : 'degraded', db: dbOk, pilot: 'Kanpur', version: '2.0.0' }, dbOk ? 200 : 503);
  });

  // Prometheus scrape endpoint
  v1.get('/health/metrics', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(`# HELP greenhabit_http_requests_total Total HTTP requests
# TYPE greenhabit_http_requests_total counter
greenhabit_http_requests_total ${totalRequests}
`);
  });

  v1.use('/', identityRouter);
  v1.use('/habits', habitRouter);
  v1.use('/', walletRouter);
  v1.use('/challenges', challengeRouter);
  v1.use('/civic', civicRouter);
  v1.use('/environment', environmentRouter);
  v1.use('/iot', iotRouter);
  v1.use('/ai', aiRouter);
  v1.use('/esg', esgRouter);
  v1.use('/organizations', organizationRouter);
  v1.use('/developer', developerRouter);

  app.use(env.API_PREFIX, v1);
  app.use(errorHandler);

  return app;
}
