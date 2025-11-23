import { BaseRepository } from './BaseRepository';
import { Remediation } from '@trivy-scanner/types';
import { SqlParams } from '../types/express';
import logger from '../utils/logger';

export class RemediationRepository extends BaseRepository {
  /**
   * Get all remediations with optional filters
   */
  async getRemediations(filters?: {
    status?: string;
    assigned_to?: string;
    priority?: string;
    limit?: number;
  }): Promise<Remediation[]> {
    const conditions: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    if (filters?.status) {
      conditions.push(`r.status = $${paramIndex++}`);
      params.push(filters.status);
    }

    if (filters?.assigned_to) {
      conditions.push(`r.assigned_to = $${paramIndex++}`);
      params.push(filters.assigned_to);
    }

    if (filters?.priority) {
      conditions.push(`r.priority = $${paramIndex++}`);
      params.push(filters.priority);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limitClause = filters?.limit ? `LIMIT $${paramIndex++}` : '';
    if (filters?.limit) params.push(filters.limit);

    const remediations = await this.queryMany<Remediation>(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        td.status as triage_status
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      LEFT JOIN triage_decisions td ON r.triage_decision_id = td.id
      ${whereClause}
      ORDER BY
        CASE r.priority
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END,
        r.target_date ASC
      ${limitClause}
      `,
      params
    );

    return remediations;
  }

  /**
   * Get remediation by ID
   */
  async getRemediationById(id: number): Promise<Remediation | null> {
    const remediation = await this.queryOne<Remediation>(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        v.description as vulnerability_description
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      WHERE r.id = $1
      `,
      [id]
    );

    return remediation;
  }

  /**
   * Create a new remediation
   */
  async createRemediation(remediation: Omit<Remediation, 'id' | 'created_at' | 'updated_at'>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO remediations (
        vulnerability_id,
        triage_decision_id,
        assigned_to,
        target_date,
        priority,
        status,
        notes,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      RETURNING id
      `,
      [
        remediation.vulnerability_id,
        remediation.triage_decision_id,
        remediation.assigned_to,
        remediation.target_date,
        remediation.priority,
        remediation.status || 'planned',
        remediation.notes
      ]
    );

    if (!result) {
      throw new Error('Failed to create remediation');
    }

    logger.info(`Created remediation ${result.id} for vulnerability ${remediation.vulnerability_id}`);
    return result.id;
  }

  /**
   * Update remediation
   */
  async updateRemediation(id: number, updates: Partial<Remediation>): Promise<boolean> {
    const updateFields: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    const allowedFields = [
      'assigned_to',
      'target_date',
      'priority',
      'status',
      'notes',
      'completed_at',
      'completion_method',
      'completed_by'
    ];

    for (const field of allowedFields) {
      if (updates[field as keyof Remediation] !== undefined) {
        updateFields.push(`${field} = $${paramIndex++}`);
        params.push(updates[field as keyof Remediation]);
      }
    }

    if (updateFields.length === 0) {
      return false;
    }

    // Handle status-specific updates
    if (updates.status === 'completed' && !updates.completed_at) {
      updateFields.push(`completed_at = NOW()`);
    }

    updateFields.push(`updated_at = NOW()`);
    params.push(id);

    const result = await this.query(
      `
      UPDATE remediations
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      `,
      params
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Updated remediation ${id}`);

      // If remediation is completed, update vulnerability status
      if (updates.status === 'completed') {
        const remediation = await this.getRemediationById(id);
        if (remediation) {
          await this.query(
            `
            UPDATE vulnerability_instances
            SET status = 'resolved',
                resolved_at = NOW(),
                resolution_type = 'manual',
                updated_at = NOW()
            WHERE vulnerability_id = $1
            `,
            [remediation.vulnerability_id]
          );
        }
      }
    }

    return this.getRowCount(result) > 0;
  }

  /**
   * Delete remediation
   */
  async deleteRemediation(id: number): Promise<boolean> {
    const result = await this.query(
      'DELETE FROM remediations WHERE id = $1',
      [id]
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Deleted remediation ${id}`);
    }

    return this.getRowCount(result) > 0;
  }

  /**
   * Get overdue remediations
   */
  async getOverdueRemediations(): Promise<Remediation[]> {
    const remediations = await this.queryMany<Remediation>(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        EXTRACT(DAY FROM (NOW() - r.target_date::timestamp)) as days_overdue
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      WHERE r.status NOT IN ('completed', 'abandoned')
        AND r.target_date < NOW()
      ORDER BY
        v.severity,
        days_overdue DESC
      `,
      []
    );

    return remediations;
  }

  /**
   * Get remediations by assignee
   */
  async getRemediationsByAssignee(assignee: string): Promise<Remediation[]> {
    const remediations = await this.queryMany<Remediation>(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      WHERE r.assigned_to = $1
        AND r.status NOT IN ('completed', 'abandoned')
      ORDER BY
        CASE r.priority
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END,
        r.target_date ASC
      `,
      [assignee]
    );

    return remediations;
  }

  /**
   * Get remediation statistics
   */
  async getRemediationStatistics(): Promise<{
    total: number;
    planned: number;
    in_progress: number;
    completed: number;
    abandoned: number;
    overdue: number;
    completion_rate: number;
    avg_completion_days: number;
  }> {
    const stats = await this.queryOne<{
      total: string;
      planned: string;
      in_progress: string;
      completed: string;
      abandoned: string;
      overdue: string;
      avg_completion_days: string;
    }>(
      `
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'planned' THEN 1 END) as planned,
        COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed,
        COUNT(CASE WHEN status = 'abandoned' THEN 1 END) as abandoned,
        COUNT(CASE WHEN status NOT IN ('completed', 'abandoned') AND target_date < NOW() THEN 1 END) as overdue,
        AVG(
          CASE WHEN status = 'completed' AND completed_at IS NOT NULL
          THEN EXTRACT(EPOCH FROM (completed_at - created_at)) / 86400
          ELSE NULL END
        ) as avg_completion_days
      FROM remediations
      WHERE created_at >= NOW() - INTERVAL '90 days'
      `,
      []
    );

    const total = parseInt(stats?.total || '0');
    const completed = parseInt(stats?.completed || '0');

    return {
      total,
      planned: parseInt(stats?.planned || '0'),
      in_progress: parseInt(stats?.in_progress || '0'),
      completed,
      abandoned: parseInt(stats?.abandoned || '0'),
      overdue: parseInt(stats?.overdue || '0'),
      completion_rate: total > 0 ? (completed / total) * 100 : 0,
      avg_completion_days: parseFloat(stats?.avg_completion_days || '0')
    };
  }

  /**
   * Get remediations for a vulnerability
   */
  async getRemediationsByVulnerability(vulnerabilityId: number): Promise<Remediation[]> {
    const remediations = await this.queryMany<Remediation>(
      `
      SELECT *
      FROM remediations
      WHERE vulnerability_id = $1
      ORDER BY created_at DESC
      `,
      [vulnerabilityId]
    );

    return remediations;
  }

  /**
   * Bulk update remediation status
   */
  async bulkUpdateStatus(
    ids: number[],
    status: string,
    updatedBy?: string
  ): Promise<number> {
    const params: SqlParams = [status, ids];
    let query = `
      UPDATE remediations
      SET status = $1,
          updated_at = NOW()
    `;

    if (status === 'completed') {
      query += `, completed_at = NOW()`;
      if (updatedBy) {
        query += `, completed_by = $3`;
        params.push(updatedBy);
      }
    }

    query += ` WHERE id = ANY($2)`;

    const result = await this.query(query, params);

    if (this.getRowCount(result) > 0) {
      logger.info(`Bulk updated ${result.rowCount} remediations to status: ${status}`);
    }

    return this.getRowCount(result);
  }
}