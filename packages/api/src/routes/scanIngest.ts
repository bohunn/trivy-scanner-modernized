import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import { validateBody } from '../middleware/validation';
import { asyncHandler } from '../middleware/errorHandler';
import logger from '../utils/logger';
import Joi from 'joi';

const router = Router();
const db = new ApiDatabase();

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
          .valid('open', 'resolved', 'false_positive', 'accepted_risk')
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

    // Start transaction for scan ingestion
    await db.query('BEGIN');

    try {
      // First, create the scan record
      const scanId = await db.query(
        `INSERT INTO scans (namespace, scan_label, status, started_at, completed_at, trivy_version, scan_config)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          scan.namespace,
          scan.scan_label,
          scan.status,
          scan.started_at,
          scan.completed_at || null,
          scan.trivy_version || null,
          scan.scan_config || null,
        ]
      );

      const actualScanId = scanId.rows[0].id;
      let totalVulnerabilities = 0;
      const totalWorkloads = workloads.length;
      let criticalVulns = 0;

      // Process workloads and their vulnerabilities
      for (const workload of workloads) {
        // Upsert workload (deduplicate by namespace, name, kind)
        const workloadResult = await db.query(
          `INSERT INTO workloads (scan_id, namespace, name, kind, image_name, image_tag, image_created, base_image_created, created_at, last_scan_id, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $1, NOW())
           ON CONFLICT (namespace, name, kind)
           DO UPDATE SET
             image_name = COALESCE(EXCLUDED.image_name, workloads.image_name),
             image_tag = COALESCE(EXCLUDED.image_tag, workloads.image_tag),
             image_created = COALESCE(EXCLUDED.image_created, workloads.image_created),
             base_image_created = COALESCE(EXCLUDED.base_image_created, workloads.base_image_created),
             last_scan_id = EXCLUDED.scan_id,
             updated_at = NOW()
           RETURNING id`,
          [
            actualScanId,
            workload.namespace,
            workload.name,
            workload.kind,
            workload.image_name || null,
            workload.image_tag || null,
            workload.image_created || null,
            workload.base_image_created || null,
            workload.created_at,
          ]
        );

        const workloadId = workloadResult.rows[0].id;

        // Track vulnerability IDs found in this scan for auto-resolution
        const currentVulnerabilityIds: number[] = [];

        // Process vulnerabilities for this workload
        for (const vuln of workload.vulnerabilities) {
          // Upsert vulnerability
          const vulnResult = await db.query(
            `INSERT INTO vulnerabilities (cve_id, package_name, package_version, severity, title, description, primary_url, published_date, fixed_version, scanner_type, first_detected, last_seen)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             ON CONFLICT (cve_id, package_name, package_version, scanner_type) DO UPDATE SET
               last_seen = EXCLUDED.last_seen,
               title = COALESCE(EXCLUDED.title, vulnerabilities.title),
               description = COALESCE(EXCLUDED.description, vulnerabilities.description),
               primary_url = COALESCE(EXCLUDED.primary_url, vulnerabilities.primary_url),
               published_date = COALESCE(EXCLUDED.published_date, vulnerabilities.published_date),
               fixed_version = COALESCE(EXCLUDED.fixed_version, vulnerabilities.fixed_version)
             RETURNING id`,
            [
              vuln.cve_id,
              vuln.package_name,
              vuln.package_version || null,
              vuln.severity,
              vuln.title || null,
              vuln.description || null,
              vuln.primary_url || null,
              vuln.published_date || null,
              vuln.fixed_version || null,
              vuln.scanner_type,
              vuln.first_detected,
              vuln.last_seen,
            ]
          );

          const vulnerabilityId = vulnResult.rows[0].id;

          // Track this vulnerability ID for auto-resolution comparison
          currentVulnerabilityIds.push(vulnerabilityId);

          // Check if this vulnerability was previously auto-resolved and needs to be reopened
          await db.reopenAutoResolvedVulnerability(workloadId, vulnerabilityId, actualScanId);

          // Create vulnerability instance
          await db.query(
            `INSERT INTO vulnerability_instances (vulnerability_id, workload_id, scan_id, status, created_at)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (vulnerability_id, workload_id) DO NOTHING`,
            [vulnerabilityId, workloadId, actualScanId, 'open', vuln.first_detected]
          );

          totalVulnerabilities++;
          if (vuln.severity === 'CRITICAL') {
            criticalVulns++;
          }
        }

        // Auto-resolve vulnerabilities that are no longer present in this scan for this workload
        const autoResolvedCount = await db.autoResolveVulnerabilities(
          workloadId,
          actualScanId,
          currentVulnerabilityIds
        );

        if (autoResolvedCount > 0) {
          logger.info(
            `Auto-resolved ${autoResolvedCount} vulnerabilities for workload ${workload.name} (ID: ${workloadId})`
          );
        }
      }

      // Commit transaction
      await db.query('COMMIT');

      res.status(201).json({
        message: 'Scan data ingested successfully',
        scanId: actualScanId,
        vulnerabilities: totalVulnerabilities,
        workloads: totalWorkloads,
        criticalVulns,
      });
    } catch (error) {
      // Rollback transaction on error
      await db.query('ROLLBACK');
      throw error;
    }
  })
);

export default router;
