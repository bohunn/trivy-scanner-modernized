import { BaseRepository } from './BaseRepository';
import { Scan, Workload } from '@trivy-scanner/types';
import { SqlParams } from '../types/express';
import logger from '../utils/logger';

export class ScanRepository extends BaseRepository {
  /**
   * Get recent scans
   */
  async getScans(limit: number = 20): Promise<Scan[]> {
    const scans = await this.queryMany<Scan>(
      `
      SELECT *
      FROM scans
      ORDER BY started_at DESC
      LIMIT $1
      `,
      [limit]
    );

    return scans;
  }

  /**
   * Get scan by ID
   */
  async getScanById(id: number): Promise<Scan | null> {
    const scan = await this.queryOne<Scan>(
      'SELECT * FROM scans WHERE id = $1',
      [id]
    );

    return scan;
  }

  /**
   * Create a new scan
   */
  async createScan(scan: Omit<Scan, 'id' | 'created_at' | 'updated_at'>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO scans (
        namespace,
        scan_label,
        status,
        started_at,
        completed_at,
        trivy_version,
        scan_config,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      RETURNING id
      `,
      [
        scan.namespace,
        scan.scan_label,
        scan.status,
        scan.started_at,
        scan.completed_at,
        scan.trivy_version,
        JSON.stringify(scan.scan_config)
      ]
    );

    if (!result) {
      throw new Error('Failed to create scan');
    }

    logger.info(`Created scan ${result.id} for namespace ${scan.namespace}`);
    return result.id;
  }

  /**
   * Update scan status
   */
  async updateScanStatus(
    id: number,
    status: 'running' | 'completed' | 'failed',
    completedAt?: string
  ): Promise<boolean> {
    const params: SqlParams = [status];
    let query = 'UPDATE scans SET status = $1';
    let paramIndex = 2;

    if (completedAt) {
      query += `, completed_at = $${paramIndex}`;
      params.push(completedAt);
      paramIndex++;
    }

    query += `, updated_at = NOW() WHERE id = $${paramIndex}`;
    params.push(id);

    const result = await this.query(query, params);
    return this.getRowCount(result) > 0;
  }

  /**
   * Get scans by namespace
   */
  async getScansByNamespace(namespace: string, limit: number = 10): Promise<Scan[]> {
    const scans = await this.queryMany<Scan>(
      `
      SELECT *
      FROM scans
      WHERE namespace = $1
      ORDER BY started_at DESC
      LIMIT $2
      `,
      [namespace, limit]
    );

    return scans;
  }

  /**
   * Get scan statistics
   */
  async getScanStatistics(days: number = 7): Promise<{
    total: number;
    successful: number;
    failed: number;
    running: number;
    avgDuration: number;
  }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const result = await this.queryOne<{
      total: string;
      successful: string;
      failed: string;
      running: string;
      avg_duration: string;
    }>(
      `
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed,
        COUNT(CASE WHEN status = 'running' THEN 1 END) as running,
        AVG(
          EXTRACT(EPOCH FROM (completed_at - started_at)) / 60
        ) FILTER (WHERE status = 'completed') as avg_duration
      FROM scans
      WHERE started_at >= $1
      `,
      [cutoffDate]
    );

    return {
      total: parseInt(result?.total || '0'),
      successful: parseInt(result?.successful || '0'),
      failed: parseInt(result?.failed || '0'),
      running: parseInt(result?.running || '0'),
      avgDuration: parseFloat(result?.avg_duration || '0')
    };
  }

  /**
   * Get workloads for a scan
   */
  async getScanWorkloads(scanId: number): Promise<Workload[]> {
    const workloads = await this.queryMany<Workload>(
      `
      SELECT *
      FROM workloads
      WHERE scan_id = $1
      ORDER BY namespace, name
      `,
      [scanId]
    );

    return workloads;
  }

  /**
   * Delete old scans
   */
  async deleteOldScans(daysToKeep: number = 90): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const result = await this.query(
      `
      DELETE FROM scans
      WHERE completed_at < $1
        AND status = 'completed'
      `,
      [cutoffDate]
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Deleted ${result.rowCount} old scans`);
    }

    return this.getRowCount(result);
  }

  /**
   * Get latest successful scan for a namespace
   */
  async getLatestSuccessfulScan(namespace: string): Promise<Scan | null> {
    const scan = await this.queryOne<Scan>(
      `
      SELECT *
      FROM scans
      WHERE namespace = $1
        AND status = 'completed'
      ORDER BY completed_at DESC
      LIMIT 1
      `,
      [namespace]
    );

    return scan;
  }

  /**
   * Get namespaces with scan activity
   */
  async getActiveNamespaces(): Promise<string[]> {
    const result = await this.queryMany<{ namespace: string }>(
      `
      SELECT DISTINCT namespace
      FROM scans
      WHERE started_at >= NOW() - INTERVAL '30 days'
      ORDER BY namespace
      `,
      []
    );

    return result.map(r => r.namespace);
  }

  /**
   * Get all namespaces from workloads
   */
  async getNamespaces(): Promise<string[]> {
    const result = await this.queryMany<{ namespace: string }>(
      `
      SELECT DISTINCT namespace
      FROM workloads
      WHERE namespace IS NOT NULL
      ORDER BY namespace ASC
      `,
      []
    );

    return result.map(r => r.namespace);
  }
}