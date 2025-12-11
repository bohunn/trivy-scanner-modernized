import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import { errorHandler } from './middleware/errorHandler';
import { userContextMiddleware, devUserMiddleware } from './middleware/userContext';
import authRouter from './routes/auth';
import vulnerabilitiesRouter from './routes/vulnerabilities';
import escalationsRouter from './routes/escalations';
import dashboardRouter from './routes/dashboard';
import scansRouter from './routes/scans';
import scanIngestRouter from './routes/scanIngest';
import triageRouter from './routes/triage';
import reportsRouter from './routes/reports';
import remediationsRouter from './routes/remediations';
import maintenanceRouter from './routes/maintenance';
import logger from './utils/logger';

dotenv.config();

const app = express();

app.use(helmet());
app.use(compression());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'Too many requests from this IP',
  standardHeaders: true,
  legacyHeaders: false
});

app.use(limiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// User context middleware - extracts user info from OAuth2 proxy headers
app.use(userContextMiddleware);

// Development user middleware - provides mock user when AUTH_DEV_USER=true
app.use(devUserMiddleware);

app.use((req, res, next) => {
  // Log health checks at trace level to reduce noise
  if (req.url === '/health') {
    logger.debug('Health check request', {
      method: req.method,
      url: req.url,
      ip: req.ip
    });
  } else {
    logger.info('API Request', {
      method: req.method,
      url: req.url,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
  }
  next();
});

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'trivy-api',
    version: process.env.npm_package_version || '1.0.0'
  });
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/vulnerabilities', vulnerabilitiesRouter);
app.use('/api/v1/escalations', escalationsRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/scans', scansRouter);
app.use('/api/v1/scans', scanIngestRouter);
app.use('/api/v1/triage', triageRouter);
app.use('/api/v1/reports', reportsRouter);
app.use('/api/v1/remediations', remediationsRouter);
app.use('/api/v1/maintenance', maintenanceRouter);

app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl
  });
});

app.use(errorHandler);

export default app;