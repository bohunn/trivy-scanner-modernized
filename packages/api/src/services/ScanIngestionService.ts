import { Pool, PoolClient } from 'pg';
import { SqlParams } from '../types/express';
import { BaseRepository } from '../repositories/BaseRepository';
import logger from '../utils/logger';
import { Scan, Workload, Vulnerability } from '@trivy-scanner/types';

// Internal types that match the API input (dates as strings)
type ScanData = Omit<Scan, 'id' | 'created_at' | 'updated_at'>;

interface WorkloadData extends Omit<Workload, 'id' | 'scan_id' | 'last_scan_id' | 'updated_at'> {
  vulnerabilities: VulnerabilityData[];
}

type VulnerabilityData = Omit<Vulnerability, 'id' | 'affected_workloads'>;

export class ScanIngestionService extends BaseRepository {
  constructor(pool?: Pool) {
    super(pool);
  }

  /**
   * Ingest scan data with all workloads and vulnerabilities
   */
  async ingestScan(scan: ScanData, workloads: WorkloadData[]): Promise<{
    scanId: number;
    vulnerabilities: number;
    workloads: number;
    criticalVulns: number;
  }> {
    return this.transaction(async (client: PoolClient) => {
      // Create the scan record
      const scanResult = await client.query(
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

      const scanId = scanResult.rows[0].id;
      let totalVulnerabilities = 0;
      const totalWorkloads = workloads.length;
      let criticalVulns = 0;

      // Process workloads and their vulnerabilities
      for (const workload of workloads) {
        // Upsert workload
        const workloadResult = await client.query(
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
            scanId,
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
        const currentVulnerabilityIds: number[] = [];

        // Process vulnerabilities for this workload
        for (const vuln of workload.vulnerabilities) {
          // Upsert vulnerability
          const vulnResult = await client.query(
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
          currentVulnerabilityIds.push(vulnerabilityId);

          // Reopen resolved vulnerabilities if they reappear (fix didn't work)
          await this.reopenResolvedVulnerability(client, workloadId, vulnerabilityId, scanId);

          // Create vulnerability instance
          await client.query(
            `INSERT INTO vulnerability_instances (vulnerability_id, workload_id, scan_id, status, created_at)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (vulnerability_id, workload_id) DO NOTHING`,
            [vulnerabilityId, workloadId, scanId, 'open', vuln.first_detected]
          );

          totalVulnerabilities++;
          if (vuln.severity === 'CRITICAL') {
            criticalVulns++;
          }
        }

        // Auto-resolve vulnerabilities that are no longer present
        const autoResolvedCount = await this.autoResolveVulnerabilities(
          client,
          workloadId,
          scanId,
          currentVulnerabilityIds
        );

        if (autoResolvedCount > 0) {
          logger.info(
            `Auto-resolved ${autoResolvedCount} vulnerabilities for workload ${workload.name} (ID: ${workloadId})`
          );
        }
      }

      return {
        scanId,
        vulnerabilities: totalVulnerabilities,
        workloads: totalWorkloads,
        criticalVulns,
      };
    });
  }

  /**
   * Reopen resolved vulnerability if it reappears in scan
   *
   * This reopens both auto-resolved AND manually resolved vulnerabilities.
   * If a vulnerability was marked "resolved" but scanner still finds it,
   * the fix didn't work and it should be reopened.
   *
   * Note: 'false_positive' and 'accepted_risk' statuses are NOT reopened
   * as those represent deliberate user decisions to exclude the vulnerability.
   */
  private async reopenResolvedVulnerability(
    client: PoolClient,
    workloadId: number,
    vulnerabilityId: number,
    scanId: number
  ): Promise<void> {
    await client.query(
      `UPDATE vulnerability_instances
       SET status = 'open',
           resolved_at = NULL,
           resolution_type = NULL,
           resolution_notes = NULL,
           scan_id = $3
       WHERE workload_id = $1
         AND vulnerability_id = $2
         AND status = 'resolved'`,
      [workloadId, vulnerabilityId, scanId]
    );
  }

  /**
   * Auto-resolve vulnerabilities not found in current scan
   */
  private async autoResolveVulnerabilities(
    client: PoolClient,
    workloadId: number,
    scanId: number,
    currentVulnerabilityIds: number[]
  ): Promise<number> {
    let whereClause = `WHERE vi.workload_id = $1
      AND vi.status = 'open'`;

    const params: SqlParams = [workloadId];

    // Only add NOT IN clause if there are vulnerability IDs
    if (currentVulnerabilityIds.length > 0) {
      whereClause += ` AND vi.vulnerability_id NOT IN (${currentVulnerabilityIds.map((_, i) => `$${i + 2}`).join(', ')})`;
      params.push(...currentVulnerabilityIds);
    }

    const result = await client.query(
      `UPDATE vulnerability_instances vi
       SET status = 'resolved',
           resolved_at = NOW(),
           resolution_type = 'auto',
           resolution_notes = 'Automatically resolved - vulnerability no longer detected in scan ${scanId}',
           scan_id = ${scanId},
           updated_at = NOW()
       ${whereClause}
       RETURNING vi.vulnerability_id`,
      params
    );

    return result.rowCount ?? 0;
  }
}