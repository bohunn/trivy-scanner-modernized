import { BaseRepository } from './BaseRepository';
import {
  TriageSession,
  TriageDecision,
  TriagePreparation,
  BulkPlan as TriageBulkPlan
} from '@trivy-scanner/types';
import { SqlParams, SqlParam } from '../types/express';
import logger from '../utils/logger';

export class TriageRepository extends BaseRepository {
  /**
   * Get all triage sessions
   */
  async getTriageSessions(): Promise<TriageSession[]> {
    const sessions = await this.queryMany<TriageSession>(
      `
      SELECT *
      FROM triage_sessions
      ORDER BY session_date DESC
      `,
      []
    );

    return sessions;
  }

  /**
   * Get triage session by ID with decisions
   */
  async getTriageSessionById(id: number): Promise<TriageSession | null> {
    const session = await this.queryOne<TriageSession>(
      'SELECT * FROM triage_sessions WHERE id = $1',
      [id]
    );

    if (!session) {
      return null;
    }

    // Get decisions for this session
    const decisions = await this.queryMany<TriageDecision>(
      `
      SELECT
        td.id,
        td.session_id as triage_session_id,
        td.vulnerability_id,
        td.decision as status,
        td.assigned_to,
        td.target_date,
        td.notes,
        td.created_at,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.fixed_version,
        r.id as remediation_id,
        r.status as remediation_status,
        r.priority as remediation_priority,
        r.target_date as remediation_target_date,
        r.assigned_to as remediation_assigned_to
      FROM triage_decisions td
      JOIN vulnerabilities v ON td.vulnerability_id = v.id
      LEFT JOIN remediations r ON td.id = r.triage_decision_id
      WHERE td.session_id = $1
      ORDER BY td.created_at DESC
      `,
      [id]
    );

    return {
      ...session,
      decisions,
      decisions_count: decisions.length
    };
  }

  /**
   * Create a new triage session
   */
  async createTriageSession(session: Partial<TriageSession>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO triage_sessions (
        session_date,
        status,
        attendees,
        notes,
        prep_lead,
        prep_notes,
        vulnerabilities_reviewed,
        vulnerabilities_flagged,
        bulk_operations_planned,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      RETURNING id
      `,
      [
        session.session_date || new Date().toISOString(),
        session.status || 'PREPARING',
        session.attendees || [],
        session.notes,
        session.prep_lead,
        session.prep_notes,
        session.vulnerabilities_reviewed || 0,
        session.vulnerabilities_flagged || 0,
        session.bulk_operations_planned || 0
      ]
    );

    if (!result) {
      throw new Error('Failed to create triage session');
    }

    logger.info(`Created triage session ${result.id}`);
    return result.id;
  }

  /**
   * Update triage session
   */
  async updateTriageSession(id: number, updates: Partial<TriageSession>): Promise<boolean> {
    const updateFields: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    const allowedFields = [
      'status', 'attendees', 'notes', 'prep_lead', 'prep_notes',
      'vulnerabilities_reviewed', 'vulnerabilities_flagged',
      'bulk_operations_planned', 'session_started_at',
      'prep_completed_at', 'completed_at'
    ];

    for (const field of allowedFields) {
      if (updates[field as keyof TriageSession] !== undefined) {
        updateFields.push(`${field} = $${paramIndex++}`);
        params.push(updates[field as keyof TriageSession] as SqlParam);
      }
    }

    if (updateFields.length === 0) {
      return false;
    }

    params.push(id);
    const result = await this.query(
      `
      UPDATE triage_sessions
      SET ${updateFields.join(', ')}
      WHERE id = $${paramIndex}
      `,
      params
    );

    return this.getRowCount(result) > 0;
  }

  /**
   * Update triage session status
   */
  async updateTriageSessionStatus(
    id: number,
    status: string,
    user?: string
  ): Promise<TriageSession | null> {
    const updates: Record<string, any> = { status };

    if (status === 'ACTIVE') {
      updates.session_started_at = new Date().toISOString();
    } else if (status === 'COMPLETED') {
      updates.completed_at = new Date().toISOString();
    } else if (status === 'PREPARING' && user) {
      updates.prep_lead = user;
    }

    const success = await this.updateTriageSession(id, updates);

    if (success) {
      return this.getTriageSessionById(id);
    }

    return null;
  }

  /**
   * Delete triage session
   */
  async deleteTriageSession(id: number): Promise<boolean> {
    const result = await this.transaction(async (client) => {
      // Delete related data first
      await client.query('DELETE FROM triage_preparations WHERE session_id = $1', [id]);
      await client.query('DELETE FROM triage_decisions WHERE session_id = $1', [id]);
      await client.query('DELETE FROM triage_bulk_plans WHERE session_id = $1', [id]);

      // Delete the session
      const deleteResult = await client.query(
        'DELETE FROM triage_sessions WHERE id = $1',
        [id]
      );

      return (deleteResult.rowCount ?? 0) > 0;
    });

    if (result) {
      logger.info(`Deleted triage session ${id}`);
    }

    return result;
  }

  /**
   * Create triage decision
   */
  async createTriageDecision(decision: Partial<TriageDecision>): Promise<number> {
    // First check if a decision already exists for this vulnerability in this session
    const existing = await this.queryOne<{ id: number }>(
      'SELECT id FROM triage_decisions WHERE session_id = $1 AND vulnerability_id = $2',
      [decision.triage_session_id, decision.vulnerability_id]
    );

    if (existing) {
      // Update existing decision
      await this.query(
        `
        UPDATE triage_decisions
        SET decision = $3, notes = $4, assigned_to = $5, target_date = $6
        WHERE session_id = $1 AND vulnerability_id = $2
        `,
        [
          decision.triage_session_id,
          decision.vulnerability_id,
          decision.status,  // Map 'status' from frontend to 'decision' in DB
          decision.notes,
          decision.assigned_to,
          decision.target_date
        ]
      );
      return existing.id;
    }

    // Create new decision
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO triage_decisions (
        session_id,
        vulnerability_id,
        decision,
        notes,
        assigned_to,
        target_date,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING id
      `,
      [
        decision.triage_session_id,
        decision.vulnerability_id,
        decision.status,  // Map 'status' from frontend to 'decision' in DB
        decision.notes,
        decision.assigned_to,
        decision.target_date
      ]
    );

    if (!result) {
      throw new Error('Failed to create triage decision');
    }

    // Update vulnerability_instances status based on decision
    if (decision.status) {
      const statusMap: Record<string, string> = {
        'needs_remediation': 'triaged',
        'accepted_risk': 'accepted_risk',
        'false_positive': 'false_positive',
        'duplicate': 'false_positive'  // Treat duplicates as false positives
      };

      const newStatus = statusMap[decision.status];
      if (newStatus) {
        await this.query(
          'UPDATE vulnerability_instances SET status = $1 WHERE vulnerability_id = $2',
          [newStatus, decision.vulnerability_id]
        );
      }
    }

    logger.info(`Created triage decision ${result.id}`);
    return result.id;
  }

  /**
   * Get triage decisions for a session
   */
  async getTriageDecisions(sessionId: number): Promise<TriageDecision[]> {
    const decisions = await this.queryMany<TriageDecision>(
      `
      SELECT
        td.id,
        td.session_id as triage_session_id,
        td.vulnerability_id,
        td.decision as status,
        td.assigned_to,
        td.target_date,
        td.notes,
        td.created_at,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.fixed_version,
        r.id as remediation_id,
        r.status as remediation_status,
        r.priority as remediation_priority,
        r.target_date as remediation_target_date,
        r.assigned_to as remediation_assigned_to
      FROM triage_decisions td
      JOIN vulnerabilities v ON td.vulnerability_id = v.id
      LEFT JOIN remediations r ON td.id = r.triage_decision_id
      WHERE td.session_id = $1
      ORDER BY td.created_at DESC
      `,
      [sessionId]
    );

    return decisions;
  }

  /**
   * Create triage preparation
   */
  async createTriagePreparation(prep: Partial<TriagePreparation>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO triage_preparations (
        session_id,
        vulnerability_id,
        prep_notes,
        priority_flag,
        preliminary_decision,
        prep_status,
        prep_by,
        prep_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      ON CONFLICT (session_id, vulnerability_id) DO UPDATE
      SET prep_notes = EXCLUDED.prep_notes,
          priority_flag = EXCLUDED.priority_flag,
          preliminary_decision = EXCLUDED.preliminary_decision,
          prep_at = NOW()
      RETURNING id
      `,
      [
        prep.triage_session_id,
        prep.vulnerability_id,
        prep.reason || '',
        prep.priority || 'medium',
        prep.suggested_action,
        'pending',
        'System'
      ]
    );

    if (!result) {
      throw new Error('Failed to create triage preparation');
    }

    return result.id;
  }

  /**
   * Get triage preparations for a session with affected workloads
   */
  async getTriagePreparations(sessionId: number): Promise<TriagePreparation[]> {
    const preparations = await this.queryMany<TriagePreparation>(
      `
      SELECT
        tp.*,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.fixed_version,
        v.primary_url,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', w.id,
                'name', w.name,
                'namespace', w.namespace,
                'kind', w.kind,
                'image_name', w.image_name,
                'image_tag', w.image_tag,
                'instance_id', vi.id,
                'instance_status', vi.status
              ) ORDER BY w.namespace, w.name
            )
            FROM vulnerability_instances vi
            JOIN workloads w ON vi.workload_id = w.id
            WHERE vi.vulnerability_id = tp.vulnerability_id
              AND vi.status = 'open'
          ),
          '[]'::json
        ) as affected_workloads
      FROM triage_preparations tp
      JOIN vulnerabilities v ON tp.vulnerability_id = v.id
      WHERE tp.session_id = $1
      ORDER BY
        CASE tp.priority_flag
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END,
        v.severity,
        tp.prep_at DESC
      `,
      [sessionId]
    );

    return preparations;
  }

  /**
   * Delete triage preparation
   */
  async deleteTriagePreparation(id: number): Promise<boolean> {
    const result = await this.query(
      'DELETE FROM triage_preparations WHERE id = $1',
      [id]
    );

    return this.getRowCount(result) > 0;
  }

  /**
   * Create triage bulk plan
   */
  async createTriageBulkPlan(plan: Partial<TriageBulkPlan>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO triage_bulk_plans (
        session_id,
        name,
        description,
        action,
        filters,
        metadata,
        estimated_count,
        status,
        created_during_prep,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      RETURNING id
      `,
      [
        plan.triage_session_id,
        plan.action_type || 'bulk_action',
        'Bulk operation',
        plan.action_type || 'update',
        JSON.stringify(plan.criteria || {}),
        JSON.stringify({}),
        plan.affected_count || 0,
        'planned',
        true
      ]
    );

    if (!result) {
      throw new Error('Failed to create triage bulk plan');
    }

    logger.info(`Created triage bulk plan ${result.id}`);
    return result.id;
  }

  /**
   * Get triage bulk plans for a session
   */
  async getTriageBulkPlans(sessionId: number): Promise<TriageBulkPlan[]> {
    const plans = await this.queryMany<TriageBulkPlan>(
      `
      SELECT *
      FROM triage_bulk_plans
      WHERE session_id = $1
      ORDER BY created_at DESC
      `,
      [sessionId]
    );

    return plans;
  }

  /**
   * Execute a bulk plan
   */
  async executeBulkPlan(planId: number): Promise<number> {
    // Get the plan details
    const plan = await this.queryOne<TriageBulkPlan>(
      'SELECT * FROM triage_bulk_plans WHERE id = $1',
      [planId]
    );

    if (!plan || plan.executed) {
      return 0;
    }

    // Build query based on criteria
    const criteria = plan.criteria as any;
    let affectedCount = 0;

    // This is simplified - in reality, you'd need to build complex queries based on criteria
    if (criteria.severity && criteria.severity.length > 0) {
      const result = await this.query(
        `
        UPDATE vulnerability_instances vi
        SET status = $1, updated_at = NOW()
        FROM vulnerabilities v
        WHERE vi.vulnerability_id = v.id
          AND v.severity = ANY($2)
        `,
        [plan.action_type, criteria.severity]
      );

      affectedCount = result.rowCount ?? 0;
    }

    // Mark plan as executed
    await this.query(
      `
      UPDATE triage_bulk_plans
      SET executed = true,
          executed_at = NOW(),
          affected_count = $2
      WHERE id = $1
      `,
      [planId, affectedCount]
    );

    logger.info(`Executed bulk plan ${planId}, affected ${affectedCount} vulnerabilities`);
    return affectedCount;
  }

  /**
   * Get triage session metrics
   */
  async getTriageSessionMetrics(sessionId: number): Promise<any> {
    const metrics = await this.queryOne(
      `
      SELECT
        ts.id,
        ts.status,
        COUNT(DISTINCT td.id) as decisions_made,
        COUNT(DISTINCT tp.id) as preparations_count,
        COUNT(DISTINCT CASE WHEN td.decision = 'needs_remediation' THEN td.id END) as needs_remediation,
        COUNT(DISTINCT CASE WHEN td.decision = 'accepted_risk' THEN td.id END) as accepted_risk,
        COUNT(DISTINCT CASE WHEN td.decision = 'false_positive' THEN td.id END) as false_positive,
        COUNT(DISTINCT tbp.id) as bulk_plans_count,
        COUNT(DISTINCT CASE WHEN tbp.executed = true THEN tbp.id END) as bulk_plans_executed
      FROM triage_sessions ts
      LEFT JOIN triage_decisions td ON ts.id = td.session_id
      LEFT JOIN triage_preparations tp ON ts.id = tp.session_id
      LEFT JOIN triage_bulk_plans tbp ON ts.id = tbp.session_id
      WHERE ts.id = $1
      GROUP BY ts.id
      `,
      [sessionId]
    );

    return metrics;
  }

  /**
   * Complete triage session
   */
  async completeTriageSession(sessionId: number): Promise<any> {
    // Calculate session duration
    const session = await this.queryOne<{ session_started_at: Date; prep_completed_at: Date }>(
      'SELECT session_started_at, prep_completed_at FROM triage_sessions WHERE id = $1',
      [sessionId]
    );

    if (!session) {
      return null;
    }

    const now = new Date();
    const sessionDuration = session.session_started_at
      ? Math.floor((now.getTime() - new Date(session.session_started_at).getTime()) / 60000)
      : null;

    const prepDuration = session.prep_completed_at && session.session_started_at
      ? Math.floor((new Date(session.session_started_at).getTime() - new Date(session.prep_completed_at).getTime()) / 60000)
      : null;

    // Update session with completion info
    await this.query(
      `
      UPDATE triage_sessions
      SET status = 'COMPLETED',
          completed_at = NOW(),
          session_duration_minutes = $2,
          prep_duration_minutes = $3
      WHERE id = $1
      `,
      [sessionId, sessionDuration, prepDuration]
    );

    // Get final metrics
    return this.getTriageSessionMetrics(sessionId);
  }
}