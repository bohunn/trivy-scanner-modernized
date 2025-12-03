import { Router } from 'express';
import { scanIngestionService } from '../repositories';
import { validateBody } from '../middleware/validation';
import { asyncHandler } from '../middleware/errorHandler';
import logger from '../utils/logger';
import Joi from 'joi';

const router = Router();

const scanIngestSchema = Joi.object({
  scan: Joi.object({
    id: Joi.number().optional(),
    namespace: Joi.string().required(),
    scan_label: Joi.string().required(),
    status: Joi.string().valid('running', 'completed', 'failed').required(),
    started_at: Joi.date().required(),
    completed_at: Joi.date().optional(),
    trivy_version: Joi.string().optional(),
    scan_config: Joi.object().optional(),
  }).required(),
  workloads: Joi.array()
    .items(
      Joi.object({
        id: Joi.number().optional(),
        scan_id: Joi.number().optional(),
        namespace: Joi.string().required(),
        name: Joi.string().required(),
        kind: Joi.string().valid('Deployment', 'StatefulSet', 'Pod', 'CronJob').required(),
        image_name: Joi.string().optional(),
        image_tag: Joi.string().optional(),
        image_created: Joi.date().optional(),
        base_image_created: Joi.date().optional(),
        created_at: Joi.date().required(),
        vulnerabilities: Joi.array()
          .items(
            Joi.object({
              cve_id: Joi.string().required(),
              package_name: Joi.string().required(),
              package_version: Joi.string().optional(),
              severity: Joi.string()
                .valid('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
                .required(),
              title: Joi.string().optional(),
              description: Joi.string().optional(),
              primary_url: Joi.string().optional(),
              published_date: Joi.date().optional(),
              fixed_version: Joi.string().optional(),
              scanner_type: Joi.string().required(),
              first_detected: Joi.date().required(),
              last_seen: Joi.date().required(),
            })
          )
          .default([]),
      })
    )
    .default([]),
  vulnerability_instances: Joi.array()
    .items(
      Joi.object({
        vulnerability_id: Joi.number().optional(),
        workload_id: Joi.number().optional(),
        scan_id: Joi.number().optional(),
        status: Joi.string()
          .valid('open', 'resolved', 'false_positive', 'accepted_risk', 'triaged')
          .default('open'),
        created_at: Joi.date().required(),
      })
    )
    .default([]),
});

router.post(
  '/ingest',
  validateBody(scanIngestSchema),
  asyncHandler(async (req: any, res: any) => {
    const { scan, workloads } = req.body;

    try {
      // Use ScanIngestionService to handle all the ingestion logic with transactions
      const result = await scanIngestionService.ingestScan(scan, workloads);

      res.status(201).json({
        message: 'Scan data ingested successfully',
        scanId: result.scanId,
        vulnerabilities: result.vulnerabilities,
        workloads: result.workloads,
        criticalVulns: result.criticalVulns,
      });
    } catch (error) {
      logger.error('Scan ingestion failed:', error);
      throw error;
    }
  })
);

export default router;
