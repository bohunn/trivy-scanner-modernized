import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import { asyncHandler } from '../middleware/errorHandler';
import Joi from 'joi';
import { validateQuery } from '../middleware/validation';

const router = Router();
const db = new ApiDatabase();

const trendsQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(365).default(30),
});

router.get(
  '/metrics',
  asyncHandler(async (req: any, res: any) => {
    const metrics = await db.getDashboardMetrics();
    res.json(metrics);
  })
);

router.get(
  '/trends',
  validateQuery(trendsQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const days = req.query.days ? parseInt(req.query.days as string) : 30;
    const trends = await db.getDashboardVulnerabilityTrends(days);
    res.json(trends);
  })
);

router.get(
  '/sla',
  asyncHandler(async (req: any, res: any) => {
    const slaMetrics = await db.getSLAMetrics();
    res.json(slaMetrics);
  })
);

router.get(
  '/namespaces',
  asyncHandler(async (req: any, res: any) => {
    const namespaces = await db.getNamespaces();
    res.json(namespaces);
  })
);

export default router;
