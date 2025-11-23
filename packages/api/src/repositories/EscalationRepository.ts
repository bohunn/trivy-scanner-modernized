import { BaseRepository } from './BaseRepository';
import { Escalation, Vulnerability } from '@trivy-scanner/types';
import { SqlParams, SqlParam } from '../types/express';
import logger from '../utils/logger';

export class EscalationRepository extends BaseRepository {
  /**
   * Get all escalations with vulnerability details
   */
  async getEscalations(filters?: {
    status?: string;
    escalation_level?: number;
    limit?: number;
  }): Promise<(Escalation & { vulnerability?: Vulnerability })[]> {
    const conditions: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    if (filters?.status) {
      conditions.push(`e.status = $${paramIndex++}`);
      params.push(filters.status);
    }

    if (filters?.escalation_level) {
      conditions.push(`e.escalation_level = $${paramIndex++}`);
      params.push(filters.escalation_level);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limitClause = filters?.limit ? `LIMIT $${paramIndex++}` : '';
    if (filters?.limit) params.push(filters.limit);

    const escalations = await this.queryMany<Escalation & Vulnerability>(
      `
      SELECT
        e.*,
        v.id as vulnerability_id,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.first_detected,
        v.last_seen
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      ${whereClause}
      ORDER BY e.escalation_level DESC, e.escalated_at DESC
      ${limitClause}
      `,
      params
    );

    // Transform the flat result into nested structure
    return escalations.map(row => ({
      id: row.id,
      vulnerability_id: row.vulnerability_id,
      escalation_level: row.escalation_level,
      escalated_at: row.escalated_at,
      escalated_by: row.escalated_by,
      reason: row.reason,
      ms_teams_message_id: row.ms_teams_message_id,
      status: row.status,
      vulnerability: {
        id: row.vulnerability_id,
        cve_id: row.cve_id,
        package_name: row.package_name,
        package_version: row.package_version,
        severity: row.severity,
        title: row.title,
        description: row.description,
        scanner_type: '',
        first_detected: row.first_detected,
        last_seen: row.last_seen
      }
    }));
  }

  /**
   * Get escalation by ID
   */
  async getEscalationById(id: number): Promise<Escalation | null> {
    const escalation = await this.queryOne<Escalation>(
      `
      SELECT
        e.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      WHERE e.id = $1
      `,
      [id]
    );

    return escalation;
  }

  /**
   * Create a new escalation
   */
  async createEscalation(
    escalation: Omit<Escalation, 'id' | 'escalated_at'>
  ): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO escalations (
        vulnerability_id,
        escalation_level,
        escalated_at,
        escalated_by,
        reason,
        ms_teams_message_id,
        status
      )
      VALUES ($1, $2, NOW(), $3, $4, $5, $6)
      RETURNING id
      `,
      [
        escalation.vulnerability_id,
        escalation.escalation_level,
        escalation.escalated_by,
        escalation.reason,
        escalation.ms_teams_message_id,
        escalation.status || 'pending'
      ]
    );

    if (!result) {
      throw new Error('Failed to create escalation');
    }

    logger.info(
      `Created escalation ${result.id} for vulnerability ${escalation.vulnerability_id} at level ${escalation.escalation_level}`
    );
    return result.id;
  }

  /**
   * Update escalation
   */
  async updateEscalation(
    id: number,
    updates: Partial<Escalation>
  ): Promise<boolean> {
    const updateFields: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    const allowedFields = [
      'escalation_level',
      'status',
      'ms_teams_message_id',
      'reason'
    ];

    for (const field of allowedFields) {
      if (updates[field as keyof Escalation] !== undefined) {
        updateFields.push(`${field} = $${paramIndex++}`);
        params.push(updates[field as keyof Escalation] as SqlParam);
      }
    }

    if (updateFields.length === 0) {
      return false;
    }

    params.push(id);

    const result = await this.query(
      `
      UPDATE escalations
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      `,
      params
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Updated escalation ${id}`);
    }

    return this.getRowCount(result) > 0;
  }

  /**
   * Delete escalation
   */
  async deleteEscalation(id: number): Promise<boolean> {
    const result = await this.query(
      'DELETE FROM escalations WHERE id = $1',
      [id]
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Deleted escalation ${id}`);
    }

    return this.getRowCount(result) > 0;
  }

  /**
   * Get escalations for a vulnerability
   */
  async getEscalationsByVulnerability(
    vulnerabilityId: number
  ): Promise<Escalation[]> {
    const escalations = await this.queryMany<Escalation>(
      `
      SELECT *
      FROM escalations
      WHERE vulnerability_id = $1
      ORDER BY escalation_level DESC, escalated_at DESC
      `,
      [vulnerabilityId]
    );

    return escalations;
  }

  /**
   * Get active escalations (not resolved)
   */
  async getActiveEscalations(): Promise<Escalation[]> {
    const escalations = await this.queryMany<Escalation>(
      `
      SELECT
        e.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        EXTRACT(DAY FROM (NOW() - e.escalated_at)) as days_since_escalation
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      WHERE e.status != 'resolved'
      ORDER BY e.escalation_level DESC, e.escalated_at ASC
      `,
      []
    );

    return escalations;
  }

  /**
   * Get escalation statistics
   */
  async getEscalationStatistics(days: number = 30): Promise<{
    total: number;
    pending: number;
    acknowledged: number;
    resolved: number;
    by_level: Record<number, number>;
    avg_resolution_days: number;
    most_escalated_severity: string;
  }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const stats = await this.queryOne<{
      total: string;
      pending: string;
      acknowledged: string;
      resolved: string;
      level_1: string;
      level_2: string;
      level_3: string;
      avg_resolution_days: string;
    }>(
      `
      SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN status = 'acknowledged' THEN 1 END) as acknowledged,
        COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved,
        COUNT(CASE WHEN escalation_level = 1 THEN 1 END) as level_1,
        COUNT(CASE WHEN escalation_level = 2 THEN 1 END) as level_2,
        COUNT(CASE WHEN escalation_level >= 3 THEN 1 END) as level_3,
        AVG(
          CASE WHEN status = 'resolved'
          THEN EXTRACT(EPOCH FROM (NOW() - escalated_at)) / 86400
          ELSE NULL END
        ) as avg_resolution_days
      FROM escalations
      WHERE escalated_at >= $1
      `,
      [cutoffDate]
    );

    // Get most escalated severity
    const severityStats = await this.queryOne<{ severity: string }>(
      `
      SELECT v.severity
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      WHERE e.escalated_at >= $1
      GROUP BY v.severity
      ORDER BY COUNT(*) DESC
      LIMIT 1
      `,
      [cutoffDate]
    );

    return {
      total: parseInt(stats?.total || '0'),
      pending: parseInt(stats?.pending || '0'),
      acknowledged: parseInt(stats?.acknowledged || '0'),
      resolved: parseInt(stats?.resolved || '0'),
      by_level: {
        1: parseInt(stats?.level_1 || '0'),
        2: parseInt(stats?.level_2 || '0'),
        3: parseInt(stats?.level_3 || '0')
      },
      avg_resolution_days: parseFloat(stats?.avg_resolution_days || '0'),
      most_escalated_severity: severityStats?.severity || 'UNKNOWN'
    };
  }

  /**
   * Auto-escalate vulnerabilities based on age and severity
   */
  async autoEscalate(rules: {
    critical_days: number;
    high_days: number;
    escalated_by?: string;
  }): Promise<number> {
    const escalated: number[] = [];

    // Find critical vulnerabilities that need escalation
    const criticalVulns = await this.queryMany<{ id: number; cve_id: string }>(
      `
      SELECT DISTINCT v.id, v.cve_id
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN escalations e ON v.id = e.vulnerability_id
      WHERE v.severity = 'CRITICAL'
        AND vi.status NOT IN ('resolved', 'false_positive', 'accepted_risk')
        AND v.first_detected <= NOW() - INTERVAL '${rules.critical_days} days'
        AND (e.id IS NULL OR e.status = 'resolved')
      `,
      []
    );

    // Find high severity vulnerabilities that need escalation
    const highVulns = await this.queryMany<{ id: number; cve_id: string }>(
      `
      SELECT DISTINCT v.id, v.cve_id
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN escalations e ON v.id = e.vulnerability_id
      WHERE v.severity = 'HIGH'
        AND vi.status NOT IN ('resolved', 'false_positive', 'accepted_risk')
        AND v.first_detected <= NOW() - INTERVAL '${rules.high_days} days'
        AND (e.id IS NULL OR e.status = 'resolved')
      `,
      []
    );

    // Create escalations for critical vulnerabilities
    for (const vuln of criticalVulns) {
      const id = await this.createEscalation({
        vulnerability_id: vuln.id,
        escalation_level: 2,
        escalated_by: rules.escalated_by || 'System',
        reason: `Auto-escalated: Critical vulnerability older than ${rules.critical_days} days`,
        status: 'pending'
      });
      escalated.push(id);
    }

    // Create escalations for high vulnerabilities
    for (const vuln of highVulns) {
      const id = await this.createEscalation({
        vulnerability_id: vuln.id,
        escalation_level: 1,
        escalated_by: rules.escalated_by || 'System',
        reason: `Auto-escalated: High vulnerability older than ${rules.high_days} days`,
        status: 'pending'
      });
      escalated.push(id);
    }

    if (escalated.length > 0) {
      logger.info(`Auto-escalated ${escalated.length} vulnerabilities`);
    }

    return escalated.length;
  }

  /**
   * Resolve an escalation
   */
  async resolveEscalation(id: number, resolvedBy?: string): Promise<boolean> {
    const result = await this.query(
      `
      UPDATE escalations
      SET status = 'resolved',
          resolved_by = $2,
          resolved_at = NOW()
      WHERE id = $1
      `,
      [id, resolvedBy || 'System']
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Resolved escalation ${id}`);
    }

    return this.getRowCount(result) > 0;
  }
}