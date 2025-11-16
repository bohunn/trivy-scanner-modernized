import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import { validateQuery } from '../middleware/validation';
import { asyncHandler } from '../middleware/errorHandler';
import logger from '../utils/logger';
import Joi from 'joi';

const router = Router();
const db = new ApiDatabase();

// Validation schemas
const reportQuerySchema = Joi.object({
  start_date: Joi.string().optional(),
  end_date: Joi.string().optional(),
  namespace: Joi.string().optional(),
  namespaces: Joi.alternatives().try(Joi.array().items(Joi.string()), Joi.string()).optional(),
  severity: Joi.alternatives()
    .try(
      Joi.array().items(Joi.string().valid('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')),
      Joi.string()
    )
    .optional(),
  format: Joi.string().valid('json', 'csv', 'pdf').default('json'),
});

const trendsQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(365).default(30),
  granularity: Joi.string().valid('daily', 'weekly', 'monthly').default('daily'),
  namespace: Joi.string().optional(),
});

const complianceQuerySchema = Joi.object({
  framework: Joi.string().valid('cis', 'nist', 'pci-dss', 'gdpr').optional(),
  namespace: Joi.string().optional(),
});

// Executive summary report
router.get(
  '/executive-summary',
  validateQuery(reportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { start_date, end_date, namespace } = req.query;

    const report = await db.getExecutiveSummaryReport({
      startDate: start_date
        ? new Date(start_date)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: end_date ? new Date(end_date) : new Date(),
      namespace,
    });

    res.json(report);
  })
);

// Detailed vulnerability report
router.get(
  '/vulnerabilities',
  validateQuery(reportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { start_date, end_date, namespace, namespaces, severity, format } = req.query;

    // Ensure namespaces is properly formatted as array
    let processedNamespaces = undefined;
    if (namespaces) {
      if (Array.isArray(namespaces)) {
        processedNamespaces = namespaces;
      } else if (typeof namespaces === 'string') {
        processedNamespaces = namespaces
          .split(',')
          .map(ns => ns.trim())
          .filter(ns => ns.length > 0);
      }
    }
    logger.debug('Namespaces parameter:', { raw: namespaces, processed: processedNamespaces });

    // Ensure severity is properly formatted as array
    let processedSeverities = undefined;
    if (severity) {
      if (Array.isArray(severity)) {
        processedSeverities = severity;
      } else if (typeof severity === 'string') {
        processedSeverities = severity
          .split(',')
          .map(s => s.trim())
          .filter(s => s.length > 0);
      }
    }
    logger.debug('Severity parameter:', { raw: severity, processed: processedSeverities });

    const startDateObj = start_date
      ? new Date(start_date)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    let endDateObj = end_date ? new Date(end_date) : new Date();

    // If end_date is just a date string (no time), set it to end of day
    if (end_date && end_date.match(/^\d{4}-\d{2}-\d{2}$/)) {
      endDateObj = new Date(end_date + 'T23:59:59.999Z');
    }

    const report = await db.getVulnerabilityReport({
      startDate: startDateObj,
      endDate: endDateObj,
      namespace,
      namespaces: processedNamespaces,
      severities: processedSeverities,
    });

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=vulnerability-report.csv');

      const csvData = db.convertToCSV(report.vulnerabilities);
      res.send(csvData);
    } else {
      res.json(report);
    }
  })
);

// Trends and analytics
router.get(
  '/trends',
  validateQuery(trendsQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { days, granularity, namespace } = req.query;

    const trends = await db.getVulnerabilityTrends({
      days: parseInt(days),
      granularity,
      namespace,
    });

    res.json(trends);
  })
);

// Compliance report
router.get(
  '/compliance',
  validateQuery(complianceQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { framework, namespace } = req.query;

    const report = await db.getComplianceReport({
      framework,
      namespace,
    });

    res.json(report);
  })
);

// Risk assessment report
router.get(
  '/risk-assessment',
  validateQuery(reportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { namespace, start_date, end_date } = req.query;

    const assessment = await db.getRiskAssessmentReport({
      namespace,
      startDate: start_date
        ? new Date(start_date)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: end_date ? new Date(end_date) : new Date(),
    });

    res.json(assessment);
  })
);

// SLA performance report
router.get(
  '/sla-performance',
  validateQuery(reportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const { namespace, start_date, end_date } = req.query;

    const slaReport = await db.getSLAPerformanceReport({
      namespace,
      startDate: start_date
        ? new Date(start_date)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: end_date ? new Date(end_date) : new Date(),
    });

    res.json(slaReport);
  })
);

// Namespace comparison report
router.get(
  '/namespace-comparison',
  asyncHandler(async (req: any, res: any) => {
    const comparison = await db.getNamespaceComparisonReport();
    res.json(comparison);
  })
);

export default router;
