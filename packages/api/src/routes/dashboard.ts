import { Router } from 'express';
import { metricsService, scanRepository } from '../repositories';
import { asyncHandler } from '../middleware/errorHandler';
import Joi from 'joi';
import { validateQuery } from '../middleware/validation';

const router = Router();

const trendsQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(365).default(30),
});

router.get(
  '/metrics',
  asyncHandler(async (req: any, res: any) => {
    const metrics = await metricsService.getDashboardMetrics();
    res.json(metrics);
  })
);

router.get(
  '/trends',
  validateQuery(trendsQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const days = req.query.days ? parseInt(req.query.days as string) : 30;
    const trends = await metricsService.getDashboardVulnerabilityTrends(days);
    res.json(trends);
  })
);

router.get(
  '/sla',
  asyncHandler(async (req: any, res: any) => {
    const slaMetrics = await metricsService.getSLAMetrics();
    res.json(slaMetrics);
  })
);

router.get(
  '/namespaces',
  asyncHandler(async (req: any, res: any) => {
    const namespaces = await scanRepository.getNamespaces();
    res.json(namespaces);
  })
);

export default router;