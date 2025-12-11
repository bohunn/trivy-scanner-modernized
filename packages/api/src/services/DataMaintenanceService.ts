import { Pool } from 'pg';
import { BaseRepository } from '../repositories/BaseRepository';
import logger from '../utils/logger';

interface CleanupResult {
  orphanedInstances: number;
  orphanedVulnerabilities: number;
  details: {
    instancesWithNullWorkload: number;
    instancesWithMissingWorkload: number;
    vulnerabilitiesWithNoInstances: number;
  };
}

/**
 * Service for database maintenance and data cleanup operations
 */
export class DataMaintenanceService extends BaseRepository {
  constructor(pool?: Pool) {
    super(pool);
  }

  /**
   * Find orphaned vulnerability data that would cause dashboard inconsistencies
   * Returns counts without making any changes
   */
  async findOrphanedData(): Promise<CleanupResult> {
    // Instances with NULL workload_id
    const nullWorkload = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(*) as count
      FROM vulnerability_instances
      WHERE workload_id IS NULL
      `,
      []
    );

    // Instances referencing non-existent workloads
    const missingWorkload = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(*) as count
      FROM vulnerability_instances vi
      LEFT JOIN workloads w ON vi.workload_id = w.id
      WHERE vi.workload_id IS NOT NULL
        AND w.id IS NULL
      `,
      []
    );

    // Vulnerabilities with no instances at all
    const noInstances = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(*) as count
      FROM vulnerabilities v
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.id IS NULL
      `,
      []
    );

    const instancesWithNullWorkload = parseInt(nullWorkload?.count || '0');
    const instancesWithMissingWorkload = parseInt(missingWorkload?.count || '0');
    const vulnerabilitiesWithNoInstances = parseInt(noInstances?.count || '0');

    return {
      orphanedInstances: instancesWithNullWorkload + instancesWithMissingWorkload,
      orphanedVulnerabilities: vulnerabilitiesWithNoInstances,
      details: {
        instancesWithNullWorkload,
        instancesWithMissingWorkload,
        vulnerabilitiesWithNoInstances
      }
    };
  }

  /**
   * Clean up orphaned vulnerability instances (no workload association)
   * These cause dashboard count mismatches between pie chart and heatmap
   */
  async cleanupOrphanedInstances(dryRun: boolean = true): Promise<{
    deleted: number;
    dryRun: boolean;
    details: Array<{ vulnerability_id: number; cve_id: string; reason: string }>;
  }> {
    // Find instances to delete
    const orphaned = await this.queryMany<{
      id: number;
      vulnerability_id: number;
      cve_id: string;
      workload_id: number | null;
    }>(
      `
      SELECT
        vi.id,
        vi.vulnerability_id,
        v.cve_id,
        vi.workload_id
      FROM vulnerability_instances vi
      JOIN vulnerabilities v ON vi.vulnerability_id = v.id
      LEFT JOIN workloads w ON vi.workload_id = w.id
      WHERE vi.workload_id IS NULL
         OR w.id IS NULL
      `,
      []
    );

    const details = orphaned.map(row => ({
      vulnerability_id: row.vulnerability_id,
      cve_id: row.cve_id,
      reason: row.workload_id === null ? 'NULL workload_id' : 'workload not found'
    }));

    if (dryRun) {
      logger.info(`[DRY RUN] Would delete ${orphaned.length} orphaned vulnerability instances`);
      return {
        deleted: 0,
        dryRun: true,
        details
      };
    }

    // Delete orphaned instances
    const result = await this.query(
      `
      DELETE FROM vulnerability_instances vi
      USING (
        SELECT vi2.id
        FROM vulnerability_instances vi2
        LEFT JOIN workloads w ON vi2.workload_id = w.id
        WHERE vi2.workload_id IS NULL OR w.id IS NULL
      ) orphaned
      WHERE vi.id = orphaned.id
      `,
      []
    );

    const deleted = this.getRowCount(result);
    logger.info(`Deleted ${deleted} orphaned vulnerability instances`);

    return {
      deleted,
      dryRun: false,
      details
    };
  }

  /**
   * Clean up vulnerabilities that have no instances
   * These are leftover records that serve no purpose
   */
  async cleanupOrphanedVulnerabilities(dryRun: boolean = true): Promise<{
    deleted: number;
    dryRun: boolean;
    details: Array<{ id: number; cve_id: string; package_name: string }>;
  }> {
    // Find vulnerabilities with no instances
    const orphaned = await this.queryMany<{
      id: number;
      cve_id: string;
      package_name: string;
    }>(
      `
      SELECT v.id, v.cve_id, v.package_name
      FROM vulnerabilities v
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.id IS NULL
      `,
      []
    );

    if (dryRun) {
      logger.info(`[DRY RUN] Would delete ${orphaned.length} orphaned vulnerabilities`);
      return {
        deleted: 0,
        dryRun: true,
        details: orphaned
      };
    }

    // Delete orphaned vulnerabilities
    const result = await this.query(
      `
      DELETE FROM vulnerabilities v
      WHERE NOT EXISTS (
        SELECT 1 FROM vulnerability_instances vi
        WHERE vi.vulnerability_id = v.id
      )
      `,
      []
    );

    const deleted = this.getRowCount(result);
    logger.info(`Deleted ${deleted} orphaned vulnerabilities`);

    return {
      deleted,
      dryRun: false,
      details: orphaned
    };
  }

  /**
   * Run full cleanup of orphaned data
   */
  async runFullCleanup(dryRun: boolean = true): Promise<{
    instances: {
      deleted: number;
      dryRun: boolean;
      details: Array<{ vulnerability_id: number; cve_id: string; reason: string }>;
    };
    vulnerabilities: {
      deleted: number;
      dryRun: boolean;
      details: Array<{ id: number; cve_id: string; package_name: string }>;
    };
  }> {
    logger.info(`Starting data cleanup (dryRun: ${dryRun})`);

    // Clean instances first, then vulnerabilities
    const instances = await this.cleanupOrphanedInstances(dryRun);
    const vulnerabilities = await this.cleanupOrphanedVulnerabilities(dryRun);

    logger.info(`Cleanup complete. Instances: ${instances.deleted}, Vulnerabilities: ${vulnerabilities.deleted}`);

    return { instances, vulnerabilities };
  }
}
