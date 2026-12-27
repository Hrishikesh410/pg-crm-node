import express from 'express';
import cookieParser from 'cookie-parser';
import { env, type AppEnv } from './config/env.js';
import {
  createCorsMiddleware,
  createCsrfMiddleware,
  createSecurityHeadersMiddleware,
  createSessionMiddleware,
  requireAuth,
} from './middleware/security.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/authRoutes.js';
import { propertyRouter } from './routes/propertyRoutes.js';
import { residentRouter } from './routes/residentRoutes.js';
import { stayRouter } from './routes/stayRoutes.js';
import { bookingRouter } from './routes/bookingRoutes.js';
import { invoiceRouter } from './routes/invoiceRoutes.js';
import { paymentRouter } from './routes/paymentRoutes.js';
import { depositRouter } from './routes/depositRoutes.js';
import { electricityRouter } from './routes/electricityRoutes.js';
import { expenseRouter } from './routes/expenseRoutes.js';
import { maintenanceRouter } from './routes/maintenanceRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';
import { simpleOpsRouter } from './routes/simpleOpsRoutes.js';
import { brandingRouter } from './routes/brandingRoutes.js';

export function createApp(config: AppEnv = env) {
  const app = express();

  // Trust only the configured reverse-proxy hop count (production default: 1 for Nginx boundary;
  // local dev default: false so direct requests cannot spoof X-Forwarded-For).
  app.set('trust proxy', config.trustProxy);
  app.locals.demoAccountEmail = config.demoAccountEmail;

  app.use(createSecurityHeadersMiddleware());
  app.use(createCorsMiddleware(config));
  app.use(cookieParser());
  app.use(express.json({ limit: '8mb' }));
  app.use(express.urlencoded({ extended: true, limit: '8mb' }));
  app.use(createSessionMiddleware(config));
  app.use(createCsrfMiddleware(config));

  // Public + auth endpoints (/api/health, /api/auth/*)
  app.use('/api', authRouter);

  // Authenticated API endpoints
  app.use('/api/branding', requireAuth, brandingRouter);
  app.use('/api', requireAuth, propertyRouter);
  app.use('/api', requireAuth, simpleOpsRouter);
  app.use('/api/residents', requireAuth, residentRouter);
  app.use('/api/stays', requireAuth, stayRouter);
  app.use('/api/bookings', requireAuth, bookingRouter);
  app.use('/api/invoices', requireAuth, invoiceRouter);
  app.use('/api/payments', requireAuth, paymentRouter);
  app.use('/api/deposits', requireAuth, depositRouter);
  app.use('/api/electricity', requireAuth, electricityRouter);
  app.use('/api/expenses', requireAuth, expenseRouter);
  app.use('/api/maintenance', requireAuth, maintenanceRouter);
  app.use('/api/dashboard', requireAuth, dashboardRouter);
  app.use('/api/reports', requireAuth, reportRouter);

  app.use(errorHandler);

  return app;
}
