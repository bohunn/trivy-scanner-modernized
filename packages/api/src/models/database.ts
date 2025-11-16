import { Pool, PoolClient } from 'pg';
import logger from '../utils/logger';
import {
  Comment,
  DashboardMetrics,
  Escalation,
  PaginatedResponse,
  Scan,
  SLAMetrics,
  Vulnerability,
  VulnerabilityListQuery,
  VulnerabilityTrend,
  Workload,
} from '../types';

export class ApiDatabase {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });
  }

  async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async query(text: string, params?: any[]): Promise<any> {
    const client = await this.getClient();
    try {
      return await client.query(text, params);
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  // Vulnerability operations
  async getVulnerabilities(
    query: VulnerabilityListQuery
  ): Promise<PaginatedResponse<Vulnerability & { affected_workloads: number }>> {
    const {
      severity = [],
      status = [],
      namespace,
      scanner_type,
      search,
      page = 1,
      limit = 50,
      sort_by = 'first_detected',
      sort_order = 'desc',
    } = query;

    const offset = (page - 1) * limit;
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Build WHERE conditions
    if (severity.length > 0) {
      conditions.push(`v.severity = ANY($${paramIndex})`);
      params.push(severity);
      paramIndex++;
    }

    if (status.length > 0) {
      conditions.push(`vi.status = ANY($${paramIndex})`);
      params.push(status);
      paramIndex++;
    }

    if (namespace) {
      conditions.push(`w.namespace = $${paramIndex}`);
      params.push(namespace);
      paramIndex++;
    }

    if (scanner_type) {
      conditions.push(`v.scanner_type = $${paramIndex}`);
      params.push(scanner_type);
      paramIndex++;
    }

    if (search) {
      conditions.push(
        `(v.cve_id ILIKE $${paramIndex} OR v.package_name ILIKE $${paramIndex} OR v.title ILIKE $${paramIndex})`
      );
      params.push(`%${search}%`);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count total records
    const countQuery = `
      SELECT COUNT(DISTINCT v.id) as total
      FROM vulnerabilities v
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN workloads w ON vi.workload_id = w.id
      ${whereClause}
    `;

    const countResult = await this.query(countQuery, params);
    const total = parseInt(countResult.rows[0].total);

    // Get paginated data
    const dataQuery = `
      SELECT
        v.*,
        COUNT(DISTINCT (w.namespace, w.name, w.kind)) as affected_workloads,
        STRING_AGG(DISTINCT w.image_name, ', ' ORDER BY w.image_name) as image_names,
        CASE
          WHEN COUNT(DISTINCT vi.status) = 1 THEN MIN(vi.status)
          WHEN COUNT(DISTINCT vi.status) > 1 THEN 'mixed'
          ELSE 'open'
        END as status,
        JSONB_AGG(DISTINCT vi.status) FILTER (WHERE vi.status IS NOT NULL) as statuses
      FROM vulnerabilities v
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN workloads w ON vi.workload_id = w.id
      ${whereClause}
      GROUP BY v.id
      ORDER BY v.${sort_by} ${sort_order.toUpperCase()}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    params.push(limit, offset);
    const dataResult = await this.query(dataQuery, params);

    return {
      data: dataResult.rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
        has_next: page * limit < total,
        has_prev: page > 1,
      },
    };
  }

  async getVulnerabilityById(
    id: number
  ): Promise<(Vulnerability & { workloads: Workload[] }) | null> {
    const vulnResult = await this.query('SELECT * FROM vulnerabilities WHERE id = $1', [id]);

    if (vulnResult.rows.length === 0) {
      return null;
    }

    const workloadsResult = await this.query(
      `
      SELECT DISTINCT ON (w.namespace, w.name, w.kind)
        w.*,
        vi.status as instance_status
      FROM workloads w
      JOIN vulnerability_instances vi ON w.id = vi.workload_id
      WHERE vi.vulnerability_id = $1
      ORDER BY w.namespace, w.name, w.kind, w.created_at DESC
    `,
      [id]
    );

    return {
      ...vulnResult.rows[0],
      workloads: workloadsResult.rows,
    };
  }

  async updateVulnerabilityStatus(id: number, status: string): Promise<boolean> {
    // First ensure the resolved_at column exists
    await this.ensureResolvedAtColumn();

    const updateFields = ['status = $1'];
    const params = [status, id];

    // Set resolved_at timestamp when status is resolved
    if (status === 'resolved') {
      updateFields.push('resolved_at = NOW()');
    } else if (status === 'open') {
      // Clear resolved_at if reopening
      updateFields.push('resolved_at = NULL');
    }

    const result = await this.query(
      `
      UPDATE vulnerability_instances
      SET ${updateFields.join(', ')}
      WHERE vulnerability_id = $2
    `,
      params
    );

    return result.rowCount > 0;
  }

  private async ensureResolvedAtColumn(): Promise<void> {
    try {
      await this.query(`
        ALTER TABLE vulnerability_instances
        ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE
      `);
    } catch {
      // Column might already exist, ignore error
    }
  }

  /**
   * Auto-resolve vulnerability instances that are no longer present in the latest scan for a workload
   * This method compares the current scan results with existing vulnerability instances
   * @param workloadId - The workload to check
   * @param scanId - The current scan ID
   * @param currentVulnerabilityIds - Array of vulnerability IDs found in the current scan
   * @returns Number of vulnerability instances auto-resolved
   */
  async autoResolveVulnerabilities(
    workloadId: number,
    scanId: number,
    currentVulnerabilityIds: number[]
  ): Promise<number> {
    // Ensure migration columns exist
    await this.query(`
      ALTER TABLE vulnerability_instances
      ADD COLUMN IF NOT EXISTS resolution_type VARCHAR(20),
      ADD COLUMN IF NOT EXISTS resolution_reason TEXT,
      ADD COLUMN IF NOT EXISTS resolved_by_scan_id INTEGER REFERENCES scans(id)
    `);

    // Find all open vulnerability instances for this workload that are NOT in the current scan
    const result = await this.query(
      `
      UPDATE vulnerability_instances
      SET
        status = 'resolved',
        resolved_at = NOW(),
        resolution_type = 'auto',
        resolution_reason = 'Automatically resolved: vulnerability no longer detected in scan',
        resolved_by_scan_id = $2
      WHERE workload_id = $1
        AND status = 'open'
        AND ($3::integer[] IS NULL OR vulnerability_id != ALL($3::integer[]))
      RETURNING id, vulnerability_id
    `,
      [workloadId, scanId, currentVulnerabilityIds.length > 0 ? currentVulnerabilityIds : null]
    );

    // Log auto-resolutions as comments and complete remediations
    for (const row of result.rows) {
      try {
        await this.query(
          `
          INSERT INTO comments (vulnerability_id, author, comment, comment_type)
          VALUES ($1, 'System', $2, 'resolution')
        `,
          [
            row.vulnerability_id,
            `Automatically resolved: Vulnerability no longer detected in scan #${scanId}`,
          ]
        );

        // Check if this vulnerability has an active remediation and complete it
        await this.query(
          `
          UPDATE remediations
          SET
            status = 'completed',
            completed_at = NOW(),
            completion_method = 'auto_resolved',
            updated_at = NOW()
          WHERE vulnerability_id = $1
          AND status IN ('planned', 'in_progress')
        `,
          [row.vulnerability_id]
        );
      } catch (error) {
        logger.error(
          `Failed to add comment for auto-resolved vulnerability ${row.vulnerability_id}:`,
          error
        );
      }
    }

    return result.rowCount || 0;
  }

  /**
   * Re-open auto-resolved vulnerabilities if they reappear in a subsequent scan
   * @param workloadId - The workload being scanned
   * @param vulnerabilityId - The vulnerability that has reappeared
   * @param scanId - The scan where it reappeared
   * @returns Whether a re-opening occurred
   */
  async reopenAutoResolvedVulnerability(
    workloadId: number,
    vulnerabilityId: number,
    scanId: number
  ): Promise<boolean> {
    // Check if there's an auto-resolved instance for this vulnerability + workload combo
    const checkResult = await this.query(
      `
      SELECT id, resolution_type
      FROM vulnerability_instances
      WHERE workload_id = $1
        AND vulnerability_id = $2
        AND status = 'resolved'
        AND resolution_type = 'auto'
      LIMIT 1
    `,
      [workloadId, vulnerabilityId]
    );

    if (checkResult.rows.length === 0) {
      return false; // Not auto-resolved, don't re-open
    }

    // Re-open the vulnerability instance
    await this.query(
      `
      UPDATE vulnerability_instances
      SET
        status = 'open',
        resolved_at = NULL,
        resolution_type = NULL,
        resolution_reason = NULL,
        resolved_by_scan_id = NULL
      WHERE workload_id = $1
        AND vulnerability_id = $2
    `,
      [workloadId, vulnerabilityId]
    );

    // Add comment about re-opening
    try {
      await this.query(
        `
        INSERT INTO comments (vulnerability_id, author, comment, comment_type)
        VALUES ($1, 'System', $2, 'resolution')
      `,
        [
          vulnerabilityId,
          `Re-opened: Vulnerability reappeared in scan #${scanId} after being auto-resolved`,
        ]
      );
    } catch (error) {
      logger.error(`Failed to add comment for re-opened vulnerability ${vulnerabilityId}:`, error);
    }

    return true;
  }

  // Comments operations
  async getVulnerabilityComments(vulnerabilityId: number): Promise<Comment[]> {
    const result = await this.query(
      `
      SELECT * FROM comments
      WHERE vulnerability_id = $1
      ORDER BY created_at DESC
    `,
      [vulnerabilityId]
    );

    return result.rows;
  }

  async addComment(comment: Omit<Comment, 'id' | 'created_at'>): Promise<number> {
    const result = await this.query(
      `
      INSERT INTO comments (vulnerability_id, author, comment, comment_type, created_at)
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING id
    `,
      [comment.vulnerability_id, comment.author, comment.comment, comment.comment_type]
    );

    return result.rows[0].id;
  }

  async deleteComment(commentId: number, vulnerabilityId: number): Promise<boolean> {
    const result = await this.query(
      `
      DELETE FROM comments
      WHERE id = $1 AND vulnerability_id = $2
    `,
      [commentId, vulnerabilityId]
    );

    return result.rowCount !== null && result.rowCount > 0;
  }

  async getVulnerabilityTriageInfo(vulnerabilityId: number): Promise<any> {
    const result = await this.query(
      `
      SELECT
        tp.prep_notes,
        tp.prep_status,
        tp.priority_flag,
        tp.prep_by,
        tp.prep_at,
        td.decision,
        td.assigned_to,
        td.target_date,
        td.notes as decision_notes,
        td.created_at as decision_at,
        vi.status as instance_status,
        e.status as escalation_status,
        e.reason as escalation_reason,
        c.comment,
        c.author as comment_author,
        c.created_at as comment_at,
        c.comment_type
      FROM vulnerabilities v
      LEFT JOIN triage_preparations tp ON v.id = tp.vulnerability_id
      LEFT JOIN triage_decisions td ON v.id = td.vulnerability_id
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN escalations e ON v.id = e.vulnerability_id
      LEFT JOIN comments c ON v.id = c.vulnerability_id
      WHERE v.id = $1
      ORDER BY td.created_at DESC NULLS LAST, c.created_at DESC NULLS LAST
      LIMIT 1
    `,
      [vulnerabilityId]
    );

    return result.rows[0] || null;
  }

  // Escalations operations
  async getEscalations(): Promise<(Escalation & { vulnerability: Vulnerability })[]> {
    const result = await this.query(`
      SELECT
        e.*,
        v.cve_id, v.package_name, v.severity, v.title
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      WHERE e.status != 'resolved'
      ORDER BY e.escalated_at DESC
    `);

    return result.rows.map((row: any) => ({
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
        severity: row.severity,
        title: row.title,
      } as Vulnerability,
    }));
  }

  async createEscalation(escalation: Omit<Escalation, 'id' | 'escalated_at'>): Promise<number> {
    const result = await this.query(
      `
      INSERT INTO escalations (vulnerability_id, escalation_level, escalated_by, reason, status, escalated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      RETURNING id
    `,
      [
        escalation.vulnerability_id,
        escalation.escalation_level,
        escalation.escalated_by,
        escalation.reason,
        escalation.status,
      ]
    );

    return result.rows[0].id;
  }

  async updateEscalation(
    id: number,
    updates: Partial<Pick<Escalation, 'status' | 'ms_teams_message_id'>>
  ): Promise<boolean> {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    const values = [id, ...Object.values(updates)];

    const result = await this.query(
      `
      UPDATE escalations
      SET ${setClause}
      WHERE id = $1
    `,
      values
    );

    return result.rowCount > 0;
  }

  // Dashboard metrics
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    // Get unique vulnerabilities with at least one instance, grouped by their overall status
    // A vulnerability is "open" if ANY instance is open
    // A vulnerability is "resolved" ONLY if ALL instances are resolved
    const metricsResult = await this.query(`
      WITH vulnerability_status AS (
        SELECT
          v.id,
          v.severity,
          CASE
            WHEN COUNT(*) FILTER (WHERE vi.status = 'open') > 0 THEN 'open'
            WHEN COUNT(*) FILTER (WHERE vi.status = 'false_positive') = COUNT(*) THEN 'false_positive'
            WHEN COUNT(*) FILTER (WHERE vi.status = 'accepted_risk') = COUNT(*) THEN 'accepted_risk'
            WHEN COUNT(*) FILTER (WHERE vi.status = 'resolved') = COUNT(*) THEN 'resolved'
            ELSE 'open'
          END as overall_status
        FROM vulnerabilities v
        INNER JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        GROUP BY v.id, v.severity
      )
      SELECT
        severity,
        overall_status as status,
        COUNT(*) as count
      FROM vulnerability_status
      GROUP BY severity, overall_status
    `);

    const [scansResult, escalationsResult, autoResolvedResult, manualResolvedResult] =
      await Promise.all([
        this.query(`
        SELECT COUNT(*) as count
        FROM scans
        WHERE started_at > NOW() - INTERVAL '7 days'
      `),
        this.query(`
        SELECT COUNT(*) as count
        FROM escalations
        WHERE status = 'pending'
      `),
        this.query(`
        SELECT COUNT(DISTINCT vulnerability_id) as count
        FROM vulnerability_instances
        WHERE resolution_type = 'auto'
        AND resolved_at > NOW() - INTERVAL '7 days'
      `),
        this.query(`
        SELECT COUNT(DISTINCT vulnerability_id) as count
        FROM vulnerability_instances
        WHERE resolution_type = 'manual'
        AND resolved_at > NOW() - INTERVAL '7 days'
      `),
      ]);

    const severityMap: Record<string, number> = {};
    const activeSeverityMap: Record<string, number> = {};
    const statusMap: Record<string, number> = {};

    for (const row of metricsResult.rows) {
      const severity = row.severity;
      const status = row.status;
      const count = parseInt(row.count);

      severityMap[severity] = (severityMap[severity] || 0) + count;

      if (status !== 'resolved') {
        activeSeverityMap[severity] = (activeSeverityMap[severity] || 0) + count;
      }

      statusMap[status] = (statusMap[status] || 0) + count;
    }

    return {
      total_vulnerabilities: Object.values(severityMap).reduce(
        (sum: number, count: any) => sum + count,
        0
      ) as number,
      total_active_vulnerabilities: Object.values(activeSeverityMap).reduce(
        (sum: number, count: any) => sum + count,
        0
      ) as number,
      by_severity: {
        CRITICAL: activeSeverityMap.CRITICAL || 0,
        HIGH: activeSeverityMap.HIGH || 0,
        MEDIUM: activeSeverityMap.MEDIUM || 0,
        LOW: activeSeverityMap.LOW || 0,
        UNKNOWN: activeSeverityMap.UNKNOWN || 0,
      },
      by_status: {
        open: statusMap.open || 0,
        resolved: statusMap.resolved || 0,
        false_positive: statusMap.false_positive || 0,
        accepted_risk: statusMap.accepted_risk || 0,
      },
      recent_scans: parseInt(scansResult.rows[0].count),
      active_escalations: parseInt(escalationsResult.rows[0].count),
      avg_resolution_time_days: await this.calculateAvgResolutionTimeDays(),
      auto_resolved_last_7_days: parseInt(autoResolvedResult.rows[0]?.count || '0'),
      manually_resolved_last_7_days: parseInt(manualResolvedResult.rows[0]?.count || '0'),
    };
  }

  async getDashboardVulnerabilityTrends(days: number = 30): Promise<VulnerabilityTrend[]> {
    const result = await this.query(`
      SELECT
        DATE(first_detected) as date,
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE severity = 'CRITICAL') as critical,
        COUNT(*) FILTER (WHERE severity = 'HIGH') as high,
        COUNT(*) FILTER (WHERE severity = 'MEDIUM') as medium,
        COUNT(*) FILTER (WHERE severity = 'LOW') as low
      FROM vulnerabilities
      WHERE first_detected > NOW() - INTERVAL '${days} days'
      GROUP BY DATE(first_detected)
      ORDER BY date DESC
    `);

    return result.rows;
  }

  async getSLAMetrics(): Promise<SLAMetrics> {
    // Simplified SLA metrics - you can enhance this based on your SLA definitions
    const result = await this.query(`
      SELECT
        COUNT(*) FILTER (WHERE severity = 'CRITICAL' AND first_detected < NOW() - INTERVAL '7 days') as overdue_critical,
        COUNT(*) FILTER (WHERE severity = 'HIGH' AND first_detected < NOW() - INTERVAL '30 days') as overdue_high,
        COUNT(*) FILTER (WHERE severity = 'CRITICAL') as total_critical,
        COUNT(*) FILTER (WHERE severity = 'HIGH') as total_high
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.status = 'open'
    `);

    const row = result.rows[0];
    const totalCritical = parseInt(row.total_critical) || 1;
    const totalHigh = parseInt(row.total_high) || 1;

    return {
      critical_sla_compliance: Math.max(
        0,
        100 - (parseInt(row.overdue_critical) / totalCritical) * 100
      ),
      high_sla_compliance: Math.max(0, 100 - (parseInt(row.overdue_high) / totalHigh) * 100),
      overdue_critical: parseInt(row.overdue_critical),
      overdue_high: parseInt(row.overdue_high),
      avg_time_to_triage: await this.calculateAvgTimeToTriageDays(),
      escalation_rate: await this.calculateEscalationRate(),
    };
  }

  // Scans operations
  async getScans(limit: number = 20): Promise<Scan[]> {
    const result = await this.query(
      `
      SELECT * FROM scans
      ORDER BY started_at DESC
      LIMIT $1
    `,
      [limit]
    );

    return result.rows;
  }

  async getScanById(id: number): Promise<Scan | null> {
    const result = await this.query('SELECT * FROM scans WHERE id = $1', [id]);
    return result.rows[0] || null;
  }

  // Triage operations
  async getTriageReport(days: number, namespace?: string): Promise<any> {
    let newCvesResult;

    // Get new CVEs with workload details
    if (namespace) {
      newCvesResult = await this.query(
        `
        SELECT
          v.id,
          v.cve_id,
          v.package_name,
          v.package_version,
          v.severity,
          v.title,
          v.description,
          v.primary_url,
          v.first_detected,
          v.fixed_version,
          COUNT(DISTINCT w.id) as affected_workloads,
          JSON_AGG(DISTINCT jsonb_build_object(
            'id', w.id,
            'name', w.name,
            'namespace', w.namespace,
            'kind', w.kind,
            'image_name', w.image_name,
            'image_tag', w.image_tag
          )) as workloads
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE v.first_detected > NOW() - INTERVAL '1 day' * $1
        AND w.namespace = $2
        AND vi.status = 'open'
        GROUP BY v.id, v.cve_id, v.package_name, v.package_version, v.severity, v.title, v.description, v.primary_url, v.first_detected, v.fixed_version
        ORDER BY v.severity DESC, v.first_detected DESC
      `,
        [days, namespace]
      );
    } else {
      newCvesResult = await this.query(
        `
        SELECT
          v.id,
          v.cve_id,
          v.package_name,
          v.package_version,
          v.severity,
          v.title,
          v.description,
          v.primary_url,
          v.first_detected,
          v.fixed_version,
          COUNT(DISTINCT w.id) as affected_workloads,
          JSON_AGG(DISTINCT jsonb_build_object(
            'id', w.id,
            'name', w.name,
            'namespace', w.namespace,
            'kind', w.kind,
            'image_name', w.image_name,
            'image_tag', w.image_tag
          )) as workloads
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE v.first_detected > NOW() - INTERVAL '1 day' * $1
        AND vi.status = 'open'
        GROUP BY v.id, v.cve_id, v.package_name, v.package_version, v.severity, v.title, v.description, v.primary_url, v.first_detected, v.fixed_version
        ORDER BY v.severity DESC, v.first_detected DESC
      `,
        [days]
      );
    }

    // Get overdue resolutions - simplified for now
    const overdueResult = await this.query(`
      SELECT
        v.id,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        v.first_detected,
        COUNT(*) as affected_workloads
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.status = 'resolved'
      AND v.last_seen > vi.created_at + INTERVAL '7 days'
      GROUP BY v.id, v.cve_id, v.package_name, v.severity, v.title, v.first_detected
      ORDER BY v.severity DESC
    `);

    // Get active escalations
    const escalationsResult = await this.query(`
      SELECT
        e.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title
      FROM escalations e
      JOIN vulnerabilities v ON e.vulnerability_id = v.id
      WHERE e.status IN ('pending', 'acknowledged')
      ORDER BY e.escalation_level DESC, e.escalated_at DESC
    `);

    return {
      report_date: new Date(),
      date_range: days,
      namespace: namespace || 'all',
      new_cves: newCvesResult.rows,
      overdue_resolutions: overdueResult.rows,
      active_escalations: escalationsResult.rows,
      summary: {
        new_cves_count: newCvesResult.rows.length,
        overdue_resolutions_count: overdueResult.rows.length,
        active_escalations_count: escalationsResult.rows.length,
        critical_count:
          newCvesResult.rows.filter((row: any) => row.severity === 'CRITICAL').length +
          overdueResult.rows.filter((row: any) => row.severity === 'CRITICAL').length,
      },
    };
  }

  async getTriageSessions(): Promise<any[]> {
    const result = await this.query(`
      SELECT
        ts.*,
        COUNT(td.id) as decisions_count
      FROM triage_sessions ts
      LEFT JOIN triage_decisions td ON ts.id = td.session_id
      GROUP BY ts.id
      ORDER BY ts.session_date DESC
    `);

    return result.rows;
  }

  async getTriageSessionById(id: number): Promise<any | null> {
    const sessionResult = await this.query(
      `
      SELECT * FROM triage_sessions WHERE id = $1
    `,
      [id]
    );

    if (sessionResult.rows.length === 0) {
      return null;
    }

    // Get decisions with CVE details, remediation info, and workload counts
    const decisionsResult = await this.query(
      `
      SELECT
        td.*,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.primary_url,
        v.fixed_version,
        r.id as remediation_id,
        r.status as remediation_status,
        r.priority as remediation_priority,
        r.completed_at as remediation_completed_at,
        r.completion_method as remediation_completion_method,
        r.updated_at as remediation_updated_at,
        COUNT(DISTINCT vi.id) as affected_instances,
        COUNT(DISTINCT vi.workload_id) as affected_workloads
      FROM triage_decisions td
      JOIN vulnerabilities v ON td.vulnerability_id = v.id
      LEFT JOIN remediations r ON r.triage_decision_id = td.id
      LEFT JOIN vulnerability_instances vi ON vi.vulnerability_id = v.id AND vi.status = 'open'
      WHERE td.session_id = $1
      GROUP BY td.id, v.id, r.id
      ORDER BY td.created_at DESC
    `,
      [id]
    );

    // For each decision, get the workload details
    const decisionsWithWorkloads = await Promise.all(
      decisionsResult.rows.map(async (decision: any) => {
        const workloadsResult = await this.query(
          `
          SELECT DISTINCT
            w.id,
            w.name,
            w.namespace,
            w.kind,
            w.image_name,
            w.image_tag,
            vi.status as instance_status
          FROM vulnerability_instances vi
          JOIN workloads w ON vi.workload_id = w.id
          WHERE vi.vulnerability_id = $1
          AND vi.status = 'open'
          ORDER BY w.namespace, w.name
          LIMIT 10
        `,
          [decision.vulnerability_id]
        );

        return {
          ...decision,
          workloads: workloadsResult.rows,
        };
      })
    );

    return {
      ...sessionResult.rows[0],
      decisions: decisionsWithWorkloads,
    };
  }

  async createTriageSession(session: any): Promise<number> {
    const result = await this.query(
      `
      INSERT INTO triage_sessions (
        session_date,
        status,
        attendees,
        notes,
        prep_lead,
        prep_notes
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id
    `,
      [
        session.session_date,
        session.status || 'PREPARING',
        session.attendees || [],
        session.notes,
        session.prep_lead,
        session.prep_notes,
      ]
    );

    return result.rows[0].id;
  }

  async updateTriageSession(id: number, updates: any): Promise<boolean> {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    const values = [id, ...Object.values(updates)];

    const result = await this.query(
      `
      UPDATE triage_sessions
      SET ${setClause}
      WHERE id = $1
    `,
      values
    );

    return result.rowCount > 0;
  }

  async deleteTriageSession(id: number): Promise<boolean> {
    // Use transaction to delete session and all related data
    await this.query('BEGIN');

    try {
      // Delete related preparations
      await this.query(
        `
        DELETE FROM triage_preparations WHERE session_id = $1
      `,
        [id]
      );

      // Delete related bulk plans
      await this.query(
        `
        DELETE FROM triage_bulk_plans WHERE session_id = $1
      `,
        [id]
      );

      // Delete related decisions
      await this.query(
        `
        DELETE FROM triage_decisions WHERE session_id = $1
      `,
        [id]
      );

      // Delete session metrics
      await this.query(
        `
        DELETE FROM triage_session_metrics WHERE session_id = $1
      `,
        [id]
      );

      // Finally, delete the session itself
      const result = await this.query(
        `
        DELETE FROM triage_sessions WHERE id = $1
      `,
        [id]
      );

      await this.query('COMMIT');
      return result.rowCount > 0;
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async createTriageDecision(decision: any): Promise<number> {
    // Start a transaction for decision and follow-up actions
    await this.query('BEGIN');

    try {
      // Insert the decision record
      const result = await this.query(
        `
        INSERT INTO triage_decisions (session_id, vulnerability_id, decision, assigned_to, target_date, notes)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `,
        [
          decision.session_id,
          decision.vulnerability_id,
          decision.decision,
          decision.assigned_to,
          decision.target_date,
          decision.notes,
        ]
      );

      const decisionId = result.rows[0].id;

      // Get preparation notes if they exist
      const prepResult = await this.query(
        `
        SELECT prep_notes FROM triage_preparations
        WHERE session_id = $1 AND vulnerability_id = $2
        ORDER BY prep_at DESC
        LIMIT 1
      `,
        [decision.session_id, decision.vulnerability_id]
      );

      const prepNotes = prepResult.rows[0]?.prep_notes;

      // Combine prep notes and decision notes for comment
      const commentParts = [];
      if (prepNotes) {
        commentParts.push(`Preparation: ${prepNotes}`);
      }
      if (decision.notes) {
        commentParts.push(`Decision: ${decision.notes}`);
      }

      // Perform follow-up actions based on decision type
      switch (decision.decision) {
        case 'accept_risk':
          // Update all instances of this vulnerability to accepted_risk
          await this.query(
            `
            UPDATE vulnerability_instances
            SET status = 'accepted_risk'
            WHERE vulnerability_id = $1
          `,
            [decision.vulnerability_id]
          );

          // Add comment explaining risk acceptance
          const acceptComment =
            commentParts.length > 0
              ? commentParts.join('\n\n')
              : 'Risk accepted during triage session';
          await this.query(
            `
            INSERT INTO comments (vulnerability_id, author, comment, comment_type)
            VALUES ($1, $2, $3, 'triage')
          `,
            [decision.vulnerability_id, decision.assigned_to || 'Triage Team', acceptComment]
          );
          break;

        case 'escalate':
          // Create escalation record
          const escalateReason =
            commentParts.length > 0 ? commentParts.join('\n\n') : 'Escalated during triage session';
          await this.query(
            `
            INSERT INTO escalations (vulnerability_id, escalation_level, escalated_by, reason, status)
            VALUES ($1, 1, $2, $3, 'pending')
          `,
            [decision.vulnerability_id, decision.assigned_to || 'Triage Team', escalateReason]
          );

          // Add comment about escalation
          await this.query(
            `
            INSERT INTO comments (vulnerability_id, author, comment, comment_type)
            VALUES ($1, $2, $3, 'escalation')
          `,
            [decision.vulnerability_id, decision.assigned_to || 'Triage Team', escalateReason]
          );
          break;

        case 'remediate':
          // Keep vulnerability instances as 'open' for remediation tracking
          // Add comment with remediation plan
          let remediateComment = `Remediation assigned${decision.assigned_to ? ' to ' + decision.assigned_to : ''}${decision.target_date ? ' with target date ' + decision.target_date : ''}.`;
          if (commentParts.length > 0) {
            remediateComment += '\n\n' + commentParts.join('\n\n');
          }
          await this.query(
            `
            INSERT INTO comments (vulnerability_id, author, comment, comment_type)
            VALUES ($1, $2, $3, 'triage')
          `,
            [decision.vulnerability_id, decision.assigned_to || 'Triage Team', remediateComment]
          );

          // Create remediation tracking record
          const vulnInfo = await this.query(
            `
            SELECT severity FROM vulnerabilities WHERE id = $1
          `,
            [decision.vulnerability_id]
          );

          const severity = vulnInfo.rows[0]?.severity;
          const priority =
            severity === 'CRITICAL'
              ? 'critical'
              : severity === 'HIGH'
                ? 'high'
                : severity === 'MEDIUM'
                  ? 'medium'
                  : 'low';

          await this.query(
            `
            INSERT INTO remediations (
              vulnerability_id,
              triage_decision_id,
              assigned_to,
              target_date,
              priority,
              status,
              notes
            ) VALUES ($1, $2, $3, $4, $5, 'planned', $6)
          `,
            [
              decision.vulnerability_id,
              decisionId,
              decision.assigned_to,
              decision.target_date,
              priority,
              decision.notes,
            ]
          );
          break;

        case 'false_positive':
          // Update all instances to false_positive
          await this.query(
            `
            UPDATE vulnerability_instances
            SET status = 'false_positive'
            WHERE vulnerability_id = $1
          `,
            [decision.vulnerability_id]
          );

          // Add comment with false positive justification
          const falsePositiveComment =
            commentParts.length > 0
              ? commentParts.join('\n\n')
              : 'Marked as false positive during triage';
          await this.query(
            `
            INSERT INTO comments (vulnerability_id, author, comment, comment_type)
            VALUES ($1, $2, $3, 'triage')
          `,
            [decision.vulnerability_id, decision.assigned_to || 'Triage Team', falsePositiveComment]
          );
          break;
      }

      await this.query('COMMIT');
      return decisionId;
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  // Enhanced triage system methods
  async createTriagePreparation(prep: any): Promise<number> {
    const result = await this.query(
      `
      INSERT INTO triage_preparations (
        session_id, vulnerability_id, prep_status, prep_notes,
        preliminary_decision, priority_flag, prep_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `,
      [
        prep.session_id,
        prep.vulnerability_id,
        prep.prep_status || 'pending',
        prep.prep_notes,
        prep.preliminary_decision,
        prep.priority_flag || 'medium',
        prep.prep_by,
      ]
    );

    return result.rows[0].id;
  }

  async updateTriagePreparation(id: number, updates: any): Promise<boolean> {
    const setClause = Object.keys(updates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    const values = [id, ...Object.values(updates)];

    const result = await this.query(
      `
      UPDATE triage_preparations
      SET ${setClause}
      WHERE id = $1
    `,
      values
    );

    return result.rowCount > 0;
  }

  async deleteTriagePreparation(id: number): Promise<boolean> {
    const result = await this.query(
      `
      DELETE FROM triage_preparations WHERE id = $1
    `,
      [id]
    );

    return result.rowCount > 0;
  }

  async getTriagePreparations(sessionId: number): Promise<any[]> {
    const result = await this.query(
      `
      SELECT
        tp.id,
        tp.session_id,
        tp.vulnerability_id,
        tp.prep_status,
        tp.prep_notes,
        tp.preliminary_decision,
        tp.priority_flag,
        tp.prep_by,
        tp.prep_at,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.primary_url,
        v.fixed_version,
        COALESCE(
          JSON_AGG(DISTINCT jsonb_build_object(
            'id', w.id,
            'name', w.name,
            'namespace', w.namespace,
            'kind', w.kind,
            'image_name', w.image_name,
            'image_tag', w.image_tag,
            'instance_status', vi.status
          )) FILTER (WHERE w.id IS NOT NULL AND vi.status = 'open'),
          '[]'::json
        ) as workloads,
        COUNT(DISTINCT CASE WHEN vi.status = 'open' THEN w.id END) as affected_workloads_count
      FROM triage_preparations tp
      JOIN vulnerabilities v ON tp.vulnerability_id = v.id
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN workloads w ON vi.workload_id = w.id
      WHERE tp.session_id = $1
      GROUP BY tp.id, tp.session_id, tp.vulnerability_id, tp.prep_status, tp.prep_notes, tp.preliminary_decision, tp.priority_flag, tp.prep_by, tp.prep_at, v.cve_id, v.package_name, v.package_version, v.severity, v.title, v.description, v.primary_url, v.fixed_version
      ORDER BY tp.priority_flag DESC, tp.prep_at ASC
    `,
      [sessionId]
    );

    return result.rows;
  }

  async createTriageBulkPlan(plan: any): Promise<number> {
    const result = await this.query(
      `
      INSERT INTO triage_bulk_plans (
        session_id, name, description, filters, estimated_count,
        action, metadata, created_during_prep
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `,
      [
        plan.session_id,
        plan.name,
        plan.description,
        JSON.stringify(plan.filters),
        plan.estimated_count || 0,
        plan.action,
        JSON.stringify(plan.metadata || {}),
        plan.created_during_prep !== false,
      ]
    );

    return result.rows[0].id;
  }

  async getTriageBulkPlans(sessionId: number): Promise<any[]> {
    const result = await this.query(
      `
      SELECT *
      FROM triage_bulk_plans
      WHERE session_id = $1
      ORDER BY created_at ASC
    `,
      [sessionId]
    );

    return result.rows.map((row: any) => ({
      ...row,
      filters: typeof row.filters === 'string' ? JSON.parse(row.filters) : row.filters,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
    }));
  }

  async executeBulkPlan(planId: number, executedBy: string): Promise<number> {
    // Start transaction for bulk operation
    await this.query('BEGIN');

    try {
      // First get the plan
      const planResult = await this.query(
        `
        SELECT * FROM triage_bulk_plans WHERE id = $1
      `,
        [planId]
      );

      if (planResult.rows.length === 0) {
        throw new Error('Bulk plan not found');
      }

      const plan = planResult.rows[0];
      const filters = typeof plan.filters === 'string' ? JSON.parse(plan.filters) : plan.filters;
      const metadata =
        typeof plan.metadata === 'string' ? JSON.parse(plan.metadata) : plan.metadata || {};

      // Build query to find matching vulnerabilities
      const whereConditions = ['1 = 1'];
      const queryParams = [];
      let paramIndex = 1;

      if (filters.severity && filters.severity.length > 0) {
        whereConditions.push(`v.severity = ANY($${paramIndex})`);
        queryParams.push(filters.severity);
        paramIndex++;
      }

      if (filters.namespace && filters.namespace.length > 0) {
        whereConditions.push(`w.namespace = ANY($${paramIndex})`);
        queryParams.push(filters.namespace);
        paramIndex++;
      }

      // Find matching vulnerabilities
      const vulnResult = await this.query(
        `
        SELECT DISTINCT v.id
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE ${whereConditions.join(' AND ')}
        AND vi.status = 'open'
      `,
        queryParams
      );

      const vulnerabilityIds = vulnResult.rows.map((row: any) => row.id);

      if (vulnerabilityIds.length === 0) {
        await this.query('COMMIT');
        return 0;
      }

      // Create individual triage decisions for each vulnerability
      for (const vulnId of vulnerabilityIds) {
        await this.query(
          `
          INSERT INTO triage_decisions (session_id, vulnerability_id, decision, notes)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (session_id, vulnerability_id) DO UPDATE SET
            decision = EXCLUDED.decision,
            notes = EXCLUDED.notes
        `,
          [plan.session_id, vulnId, plan.action, `Bulk operation: ${plan.name}`]
        );
      }

      // Apply follow-up actions based on decision type (same as individual decisions)
      const bulkNotes = metadata.reason || `Bulk operation: ${plan.name}`;
      const assignedTo = metadata.assigned_to || executedBy || 'Triage Team';

      switch (plan.action) {
        case 'accept_risk':
          // Update all instances of these vulnerabilities to accepted_risk
          await this.query(
            `
            UPDATE vulnerability_instances
            SET status = 'accepted_risk'
            WHERE vulnerability_id = ANY($1)
          `,
            [vulnerabilityIds]
          );

          // Add comments for each vulnerability
          for (const vulnId of vulnerabilityIds) {
            await this.query(
              `
              INSERT INTO comments (vulnerability_id, author, comment, comment_type)
              VALUES ($1, $2, $3, 'triage')
            `,
              [vulnId, assignedTo, bulkNotes || 'Risk accepted during bulk triage operation']
            );
          }
          break;

        case 'escalate':
          // Create escalation records for each vulnerability
          for (const vulnId of vulnerabilityIds) {
            await this.query(
              `
              INSERT INTO escalations (vulnerability_id, escalation_level, escalated_by, reason, status)
              VALUES ($1, 1, $2, $3, 'pending')
            `,
              [vulnId, assignedTo, bulkNotes || 'Escalated during bulk triage operation']
            );

            // Add comment about escalation
            await this.query(
              `
              INSERT INTO comments (vulnerability_id, author, comment, comment_type)
              VALUES ($1, $2, $3, 'escalation')
            `,
              [vulnId, assignedTo, bulkNotes || 'Escalated for security review']
            );
          }
          break;

        case 'remediate':
          // Keep vulnerability instances as 'open' for remediation tracking
          // Add comments with remediation plan for each vulnerability
          for (const vulnId of vulnerabilityIds) {
            await this.query(
              `
              INSERT INTO comments (vulnerability_id, author, comment, comment_type)
              VALUES ($1, $2, $3, 'triage')
            `,
              [
                vulnId,
                assignedTo,
                `Remediation assigned via bulk operation${metadata.assigned_to ? ' to ' + metadata.assigned_to : ''}${metadata.target_date ? ' with target date ' + metadata.target_date : ''}. ${bulkNotes}`,
              ]
            );
          }
          break;

        case 'false_positive':
          // Update all instances to false_positive
          await this.query(
            `
            UPDATE vulnerability_instances
            SET status = 'false_positive'
            WHERE vulnerability_id = ANY($1)
          `,
            [vulnerabilityIds]
          );

          // Add comments with false positive justification
          for (const vulnId of vulnerabilityIds) {
            await this.query(
              `
              INSERT INTO comments (vulnerability_id, author, comment, comment_type)
              VALUES ($1, $2, $3, 'triage')
            `,
              [
                vulnId,
                assignedTo,
                bulkNotes || 'Marked as false positive during bulk triage operation',
              ]
            );
          }
          break;
      }

      // Update plan status
      await this.query(
        `
        UPDATE triage_bulk_plans
        SET status = 'executed', actual_count = $1, executed_at = NOW(), executed_by = $2
        WHERE id = $3
      `,
        [vulnerabilityIds.length, executedBy, planId]
      );

      await this.query('COMMIT');
      return vulnerabilityIds.length;
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async getTriageSessionMetrics(sessionId: number): Promise<any> {
    const result = await this.query(
      `
      SELECT * FROM triage_session_metrics WHERE session_id = $1
    `,
      [sessionId]
    );

    return result.rows[0] || null;
  }

  async updateTriageSessionStatus(
    sessionId: number,
    status: string,
    user?: string
  ): Promise<boolean> {
    let updateClause = 'status = $2';
    const params = [sessionId, status];

    if (status === 'ACTIVE') {
      updateClause += ', session_started_at = NOW()';
      if (user) {
        updateClause += ', prep_completed_at = NOW()';
      }
    } else if (status === 'COMPLETED') {
      updateClause += ', completed_at = NOW()';
    }

    const result = await this.query(
      `
      UPDATE triage_sessions
      SET ${updateClause}
      WHERE id = $1
    `,
      params
    );

    return result.rowCount > 0;
  }

  async completeTriageSession(sessionId: number): Promise<any> {
    await this.query('BEGIN');

    try {
      // Get session details
      const sessionResult = await this.query(
        `
        SELECT * FROM triage_sessions WHERE id = $1
      `,
        [sessionId]
      );

      if (sessionResult.rows.length === 0) {
        throw new Error('Session not found');
      }

      const session = sessionResult.rows[0];

      // Calculate session duration
      const sessionDuration = session.session_started_at
        ? Math.round((Date.now() - new Date(session.session_started_at).getTime()) / (1000 * 60))
        : 0;

      const prepDuration =
        session.prep_completed_at && session.session_started_at
          ? Math.round(
              (new Date(session.session_started_at).getTime() -
                new Date(session.prep_completed_at).getTime()) /
                (1000 * 60)
            )
          : 0;

      // Get decision counts
      const decisionsResult = await this.query(
        `
        SELECT
          COUNT(*) as total_decisions,
          COUNT(*) FILTER (WHERE decision = 'accept_risk') as accept_risk_count,
          COUNT(*) FILTER (WHERE decision = 'escalate') as escalate_count,
          COUNT(*) FILTER (WHERE decision = 'remediate') as remediate_count,
          COUNT(*) FILTER (WHERE decision = 'false_positive') as false_positive_count
        FROM triage_decisions
        WHERE session_id = $1
      `,
        [sessionId]
      );

      const decisions = decisionsResult.rows[0];

      // Update session with completion info
      await this.query(
        `
        UPDATE triage_sessions
        SET
          status = 'COMPLETED',
          completed_at = NOW(),
          session_duration_minutes = $2,
          prep_duration_minutes = $3
        WHERE id = $1
      `,
        [sessionId, sessionDuration, prepDuration]
      );

      // Calculate and upsert metrics
      await this.query(
        `
        INSERT INTO triage_session_metrics (
          session_id, total_vulnerabilities, decisions_made,
          individual_decisions_count, session_duration_minutes,
          prep_duration_minutes, decision_breakdown, calculated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
        ON CONFLICT (session_id) DO UPDATE SET
          total_vulnerabilities = EXCLUDED.total_vulnerabilities,
          decisions_made = EXCLUDED.decisions_made,
          individual_decisions_count = EXCLUDED.individual_decisions_count,
          session_duration_minutes = EXCLUDED.session_duration_minutes,
          prep_duration_minutes = EXCLUDED.prep_duration_minutes,
          decision_breakdown = EXCLUDED.decision_breakdown,
          calculated_at = NOW()
      `,
        [
          sessionId,
          decisions.total_decisions,
          decisions.total_decisions,
          decisions.total_decisions,
          sessionDuration,
          prepDuration,
          JSON.stringify({
            accept_risk: parseInt(decisions.accept_risk_count),
            escalate: parseInt(decisions.escalate_count),
            remediate: parseInt(decisions.remediate_count),
            false_positive: parseInt(decisions.false_positive_count),
          }),
        ]
      );

      await this.query('COMMIT');

      return {
        session_id: sessionId,
        status: 'COMPLETED',
        total_decisions: parseInt(decisions.total_decisions),
        session_duration_minutes: sessionDuration,
        prep_duration_minutes: prepDuration,
        decision_breakdown: {
          accept_risk: parseInt(decisions.accept_risk_count),
          escalate: parseInt(decisions.escalate_count),
          remediate: parseInt(decisions.remediate_count),
          false_positive: parseInt(decisions.false_positive_count),
        },
      };
    } catch (error) {
      await this.query('ROLLBACK');
      throw error;
    }
  }

  async getOverdueResolutions(): Promise<any[]> {
    const result = await this.query(`
      SELECT
        v.id,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        v.first_detected,
        vi.status,
        vi.created_at as marked_resolved_at,
        v.last_seen,
        COUNT(*) OVER (PARTITION BY v.id) as affected_workloads
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.status = 'resolved'
      AND v.last_seen > vi.created_at + INTERVAL '7 days'
      ORDER BY v.severity DESC, v.last_seen DESC
    `);

    return result.rows;
  }

  // Remediation tracking methods
  async getRemediations(filters: {
    status?: string;
    assigned_to?: string;
    overdue?: boolean;
  }): Promise<any[]> {
    const conditions = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (filters.status) {
      conditions.push(`r.status = $${paramIndex++}`);
      params.push(filters.status);
    }

    if (filters.assigned_to) {
      conditions.push(`r.assigned_to = $${paramIndex++}`);
      params.push(filters.assigned_to);
    }

    if (filters.overdue) {
      conditions.push(`r.target_date < NOW() AND r.status NOT IN ('completed', 'abandoned')`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await this.query(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.severity,
        v.title,
        COALESCE(
          JSON_AGG(DISTINCT jsonb_build_object(
            'id', w.id,
            'name', w.name,
            'namespace', w.namespace,
            'kind', w.kind
          )) FILTER (WHERE w.id IS NOT NULL),
          '[]'::json
        ) as affected_workloads,
        COUNT(DISTINCT w.id) as affected_workloads_count
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id AND vi.status = 'open'
      LEFT JOIN workloads w ON vi.workload_id = w.id
      ${whereClause}
      GROUP BY r.id, v.cve_id, v.package_name, v.severity, v.title
      ORDER BY
        CASE
          WHEN r.target_date < NOW() AND r.status NOT IN ('completed', 'abandoned') THEN 0
          ELSE 1
        END,
        r.priority DESC,
        r.target_date ASC NULLS LAST
    `,
      params
    );

    return result.rows;
  }

  async getRemediationById(id: number): Promise<any> {
    const result = await this.query(
      `
      SELECT
        r.*,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.primary_url,
        v.fixed_version,
        COALESCE(
          JSON_AGG(DISTINCT jsonb_build_object(
            'id', w.id,
            'name', w.name,
            'namespace', w.namespace,
            'kind', w.kind,
            'image_name', w.image_name,
            'image_tag', w.image_tag
          )) FILTER (WHERE w.id IS NOT NULL),
          '[]'::json
        ) as affected_workloads
      FROM remediations r
      JOIN vulnerabilities v ON r.vulnerability_id = v.id
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id AND vi.status = 'open'
      LEFT JOIN workloads w ON vi.workload_id = w.id
      WHERE r.id = $1
      GROUP BY r.id, v.cve_id, v.package_name, v.package_version, v.severity, v.title, v.description, v.primary_url, v.fixed_version
    `,
      [id]
    );

    return result.rows[0];
  }

  async updateRemediation(
    id: number,
    updates: { status?: string; notes?: string }
  ): Promise<boolean> {
    const sets = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (updates.status) {
      sets.push(`status = $${paramIndex++}`);
      params.push(updates.status);
    }

    if (updates.notes !== undefined) {
      sets.push(`notes = $${paramIndex++}`);
      params.push(updates.notes);
    }

    if (sets.length === 0) return false;

    params.push(id);
    const result = await this.query(
      `
      UPDATE remediations
      SET ${sets.join(', ')}
      WHERE id = $${paramIndex}
    `,
      params
    );

    return result.rowCount > 0;
  }

  // Reporting methods
  async getExecutiveSummaryReport(options: {
    startDate: Date;
    endDate: Date;
    namespace?: string;
  }): Promise<any> {
    const { startDate, endDate, namespace } = options;
    const namespaceFilter = namespace ? `AND w.namespace = $3` : '';
    const params = [startDate.toISOString(), endDate.toISOString()];
    if (namespace) params.push(namespace);

    // Get summary metrics
    const summaryResult = await this.query(
      `
      WITH vulnerability_summary AS (
        SELECT
          COUNT(DISTINCT v.id) as total_vulnerabilities,
          COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' THEN v.id END) as critical_count,
          COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' THEN v.id END) as high_count,
          COUNT(DISTINCT CASE WHEN v.severity = 'MEDIUM' THEN v.id END) as medium_count,
          COUNT(DISTINCT CASE WHEN v.severity = 'LOW' THEN v.id END) as low_count,
          COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved_count,
          COUNT(DISTINCT w.namespace) as affected_namespaces
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE v.first_detected >= $1 AND v.first_detected <= $2
        ${namespaceFilter}
      ),
      escalation_summary AS (
        SELECT
          COUNT(*) as total_escalations,
          COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_escalations
        FROM escalations e
        JOIN vulnerabilities v ON e.vulnerability_id = v.id
        WHERE e.escalated_at >= $1 AND e.escalated_at <= $2
      ),
      scan_summary AS (
        SELECT
          COUNT(*) as total_scans,
          COUNT(CASE WHEN status = 'completed' THEN 1 END) as successful_scans
        FROM scans s
        WHERE s.started_at >= $1 AND s.started_at <= $2
        ${namespace ? `AND s.namespace = $${params.length}` : ''}
      )
      SELECT * FROM vulnerability_summary, escalation_summary, scan_summary
    `,
      params
    );

    // Get trend data (last 7 days for comparison)
    const trendResult = await this.query(
      `
      SELECT
        DATE(v.first_detected) as date,
        COUNT(*) as new_vulnerabilities,
        COUNT(CASE WHEN v.severity = 'CRITICAL' THEN 1 END) as critical_new
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.first_detected >= ($1::timestamp - INTERVAL '7 days') AND v.first_detected <= $2
      ${namespaceFilter}
      GROUP BY DATE(v.first_detected)
      ORDER BY date DESC
    `,
      params
    );

    return {
      summary: summaryResult.rows[0],
      trend: trendResult.rows,
      report_period: {
        start_date: startDate,
        end_date: endDate,
        namespace: namespace || 'all',
      },
      generated_at: new Date().toISOString(),
    };
  }

  async getVulnerabilityReport(options: {
    startDate: Date;
    endDate: Date;
    namespace?: string;
    namespaces?: string[];
    severities?: string[];
  }): Promise<any> {
    const { startDate, endDate, namespace, namespaces, severities } = options;
    const conditions = [`v.first_detected >= $1`, `v.first_detected <= $2`];
    const params: any[] = [startDate.toISOString(), endDate.toISOString()];
    let paramIndex = 3;

    // Handle both single namespace and multiple namespaces
    if (namespaces && namespaces.length > 0) {
      conditions.push(`w.namespace = ANY($${paramIndex})`);
      params.push(namespaces);
      paramIndex++;
    } else if (namespace) {
      conditions.push(`w.namespace = $${paramIndex}`);
      params.push(namespace);
      paramIndex++;
    }

    if (severities && severities.length > 0) {
      conditions.push(`v.severity = ANY($${paramIndex})`);
      params.push(severities);
      paramIndex++;
    }

    // Exclude resolved vulnerabilities
    conditions.push(`vi.status = 'open'`);

    const result = await this.query(
      `
      SELECT
        v.id,
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.description,
        v.first_detected,
        v.last_seen,
        MIN(vi.status) as status,
        STRING_AGG(DISTINCT w.namespace, ', ' ORDER BY w.namespace) as namespaces,
        COUNT(DISTINCT (w.namespace, w.name, w.kind)) as affected_workloads,
        STRING_AGG(DISTINCT w.image_name, ', ' ORDER BY w.image_name) as image_names
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE ${conditions.join(' AND ')}
      GROUP BY v.id, v.cve_id, v.package_name, v.package_version, v.severity, v.title, v.description, v.first_detected, v.last_seen
      ORDER BY v.severity DESC, v.first_detected DESC
    `,
      params
    );

    // Determine namespace display for report period
    let namespaceDisplay = 'all';
    if (namespaces && namespaces.length > 0) {
      namespaceDisplay = namespaces.join(', ');
    } else if (namespace) {
      namespaceDisplay = namespace;
    }

    return {
      vulnerabilities: result.rows,
      total_count: result.rows.length,
      report_period: {
        start_date: startDate,
        end_date: endDate,
        namespace: namespaceDisplay,
      },
    };
  }

  async getVulnerabilityTrends(options: {
    days: number;
    granularity: string;
    namespace?: string;
  }): Promise<any> {
    const { days, granularity, namespace } = options;
    let dateGroup = `DATE(v.first_detected)`;

    if (granularity === 'weekly') {
      dateGroup = `DATE_TRUNC('week', v.first_detected)`;
    } else if (granularity === 'monthly') {
      dateGroup = `DATE_TRUNC('month', v.first_detected)`;
    }

    const namespaceFilter = namespace ? `AND w.namespace = $2` : '';
    const params: any[] = [days];
    if (namespace) params.push(namespace);

    const result = await this.query(
      `
      SELECT
        ${dateGroup} as period,
        COUNT(*) as total_vulnerabilities,
        COUNT(CASE WHEN v.severity = 'CRITICAL' THEN 1 END) as critical_count,
        COUNT(CASE WHEN v.severity = 'HIGH' THEN 1 END) as high_count,
        COUNT(CASE WHEN v.severity = 'MEDIUM' THEN 1 END) as medium_count,
        COUNT(CASE WHEN v.severity = 'LOW' THEN 1 END) as low_count,
        COUNT(DISTINCT w.namespace) as affected_namespaces
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.first_detected >= NOW() - INTERVAL '1 day' * $1
      ${namespaceFilter}
      GROUP BY ${dateGroup}
      ORDER BY period DESC
    `,
      params
    );

    return {
      trends: result.rows,
      granularity,
      days,
      namespace: namespace || 'all',
    };
  }

  async getComplianceReport(options: { framework?: string; namespace?: string }): Promise<any> {
    const { framework, namespace } = options;

    // Basic compliance metrics based on vulnerability management
    const namespaceFilter = namespace ? `AND w.namespace = $1` : '';
    const params = namespace ? [namespace] : [];

    const result = await this.query(
      `
      WITH compliance_metrics AS (
        SELECT
          COUNT(DISTINCT v.id) as total_vulnerabilities,
          COUNT(DISTINCT CASE WHEN v.severity IN ('CRITICAL', 'HIGH') THEN v.id END) as high_risk_vulns,
          COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved_vulns,
          COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' AND vi.status != 'resolved'
                               AND v.first_detected < NOW() - INTERVAL '7 days' THEN v.id END) as overdue_critical,
          COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' AND vi.status != 'resolved'
                               AND v.first_detected < NOW() - INTERVAL '30 days' THEN v.id END) as overdue_high,
          AVG(EXTRACT(EPOCH FROM (COALESCE(vi.created_at, NOW()) - v.first_detected))/86400) as avg_resolution_days
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE true ${namespaceFilter}
      )
      SELECT *,
        CASE
          WHEN overdue_critical = 0 AND overdue_high <= (high_risk_vulns * 0.1) THEN 'COMPLIANT'
          WHEN overdue_critical <= (total_vulnerabilities * 0.05) THEN 'PARTIALLY_COMPLIANT'
          ELSE 'NON_COMPLIANT'
        END as compliance_status,
        ROUND((resolved_vulns::float / NULLIF(total_vulnerabilities, 0) * 100)::numeric, 2) as resolution_rate
      FROM compliance_metrics
    `,
      params
    );

    return {
      framework: framework || 'general',
      namespace: namespace || 'all',
      compliance: result.rows[0],
      generated_at: new Date().toISOString(),
    };
  }

  async getRiskAssessmentReport(options: {
    namespace?: string;
    startDate: Date;
    endDate: Date;
  }): Promise<any> {
    const { namespace, startDate, endDate } = options;
    const namespaceFilter = namespace ? `AND w.namespace = $3` : '';
    const params = [startDate.toISOString(), endDate.toISOString()];
    if (namespace) params.push(namespace);

    const result = await this.query(
      `
      WITH risk_metrics AS (
        SELECT
          w.namespace,
          COUNT(DISTINCT v.id) as total_vulnerabilities,
          COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' THEN v.id END) as critical_vulns,
          COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' THEN v.id END) as high_vulns,
          COUNT(DISTINCT w.id) as total_workloads,
          COUNT(DISTINCT CASE WHEN vi.status = 'open' THEN w.id END) as vulnerable_workloads,
          AVG(CASE
            WHEN v.severity = 'CRITICAL' THEN 10
            WHEN v.severity = 'HIGH' THEN 7
            WHEN v.severity = 'MEDIUM' THEN 5
            WHEN v.severity = 'LOW' THEN 2
            ELSE 1
          END) as avg_risk_score
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE v.first_detected >= $1 AND v.first_detected <= $2
        ${namespaceFilter}
        GROUP BY w.namespace
      )
      SELECT *,
        CASE
          WHEN critical_vulns > 0 OR avg_risk_score > 7 THEN 'HIGH'
          WHEN high_vulns > 0 OR avg_risk_score > 5 THEN 'MEDIUM'
          ELSE 'LOW'
        END as risk_level,
        ROUND((vulnerable_workloads::float / NULLIF(total_workloads, 0) * 100)::numeric, 2) as exposure_percentage
      FROM risk_metrics
      ORDER BY avg_risk_score DESC
    `,
      params
    );

    return {
      risk_assessment: result.rows,
      report_period: {
        start_date: startDate,
        end_date: endDate,
      },
      namespace: namespace || 'all',
    };
  }

  async getSLAPerformanceReport(options: {
    namespace?: string;
    startDate: Date;
    endDate: Date;
  }): Promise<any> {
    const { namespace, startDate, endDate } = options;
    const namespaceFilter = namespace ? `AND w.namespace = $3` : '';
    const params = [startDate.toISOString(), endDate.toISOString()];
    if (namespace) params.push(namespace);

    const result = await this.query(
      `
      WITH sla_metrics AS (
        SELECT
          v.severity,
          COUNT(*) as total_vulnerabilities,
          COUNT(CASE WHEN vi.status = 'resolved' THEN 1 END) as resolved_count,
          AVG(CASE WHEN vi.status = 'resolved'
               THEN EXTRACT(EPOCH FROM (vi.created_at - v.first_detected))/86400
               ELSE NULL END) as avg_resolution_days,
          COUNT(CASE WHEN v.severity = 'CRITICAL' AND vi.status != 'resolved'
                     AND v.first_detected < NOW() - INTERVAL '7 days' THEN 1 END) as critical_overdue,
          COUNT(CASE WHEN v.severity = 'HIGH' AND vi.status != 'resolved'
                     AND v.first_detected < NOW() - INTERVAL '30 days' THEN 1 END) as high_overdue,
          COUNT(CASE WHEN v.severity IN ('MEDIUM', 'LOW') AND vi.status != 'resolved'
                     AND v.first_detected < NOW() - INTERVAL '90 days' THEN 1 END) as medium_low_overdue
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        JOIN workloads w ON vi.workload_id = w.id
        WHERE v.first_detected >= $1 AND v.first_detected <= $2
        ${namespaceFilter}
        GROUP BY v.severity
      )
      SELECT *,
        ROUND((resolved_count::float / NULLIF(total_vulnerabilities, 0) * 100)::numeric, 2) as resolution_rate,
        CASE v.severity
          WHEN 'CRITICAL' THEN 7
          WHEN 'HIGH' THEN 30
          WHEN 'MEDIUM' THEN 90
          ELSE 180
        END as sla_target_days,
        CASE
          WHEN v.severity = 'CRITICAL' AND critical_overdue = 0 THEN true
          WHEN v.severity = 'HIGH' AND high_overdue = 0 THEN true
          WHEN v.severity IN ('MEDIUM', 'LOW') AND medium_low_overdue = 0 THEN true
          ELSE false
        END as sla_met
      FROM sla_metrics
      ORDER BY
        CASE v.severity
          WHEN 'CRITICAL' THEN 1
          WHEN 'HIGH' THEN 2
          WHEN 'MEDIUM' THEN 3
          ELSE 4
        END
    `,
      params
    );

    return {
      sla_performance: result.rows,
      report_period: {
        start_date: startDate,
        end_date: endDate,
      },
      namespace: namespace || 'all',
    };
  }

  async getNamespaceComparisonReport(): Promise<any> {
    const result = await this.query(`
      WITH namespace_stats AS (
        SELECT
          w.namespace,
          COUNT(DISTINCT CASE WHEN vi.status != 'resolved' THEN v.id END) as total_vulnerabilities,
          COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved_vulnerabilities,
          COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' AND vi.status != 'resolved' THEN v.id END) as critical_count,
          COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' AND vi.status != 'resolved' THEN v.id END) as high_count,
          COUNT(DISTINCT w.id) as total_workloads,
          COUNT(DISTINCT s.id) as total_scans,
          MAX(s.started_at) as last_scan_date
        FROM workloads w
        LEFT JOIN vulnerability_instances vi ON w.id = vi.workload_id
        LEFT JOIN vulnerabilities v ON vi.vulnerability_id = v.id
        LEFT JOIN scans s ON w.scan_id = s.id
        GROUP BY w.namespace
      )
      SELECT *,
        ROUND((total_vulnerabilities::float / NULLIF(total_workloads, 0))::numeric, 2) as vulns_per_workload,
        CASE
          WHEN critical_count > 0 THEN 'HIGH'
          WHEN high_count > 0 THEN 'MEDIUM'
          ELSE 'LOW'
        END as risk_level
      FROM namespace_stats
      ORDER BY total_vulnerabilities DESC, critical_count DESC
    `);

    return {
      namespace_comparison: result.rows,
      generated_at: new Date().toISOString(),
    };
  }

  async getNamespaces(): Promise<string[]> {
    const result = await this.query(`
      SELECT DISTINCT namespace
      FROM workloads
      WHERE namespace IS NOT NULL
      ORDER BY namespace ASC
    `);

    return result.rows.map((row: any) => row.namespace);
  }

  convertToCSV(data: any[]): string {
    if (data.length === 0) return '';

    const headers = Object.keys(data[0]);
    const csvRows = [headers.join(',')];

    for (const row of data) {
      const values = headers.map(header => {
        const value = row[header];
        return typeof value === 'string' ? `"${value.replace(/"/g, '""')}"` : value;
      });
      csvRows.push(values.join(','));
    }

    return csvRows.join('\n');
  }

  // Metric calculation methods
  private async calculateAvgResolutionTimeDays(): Promise<number> {
    try {
      // Ensure the resolved_at column exists
      await this.ensureResolvedAtColumn();

      const result = await this.query(`
        SELECT AVG(EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected))/86400) as avg_days
        FROM vulnerabilities v
        JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
        WHERE vi.status = 'resolved'
          AND vi.resolved_at IS NOT NULL
          AND v.first_detected IS NOT NULL
      `);

      const avgDays = result.rows[0]?.avg_days;
      return avgDays ? Math.round(parseFloat(avgDays) * 10) / 10 : 0; // Round to 1 decimal
    } catch (error) {
      logger.error('Error calculating avg resolution time:', error);
      return 0;
    }
  }

  private async calculateAvgTimeToTriageDays(): Promise<number> {
    try {
      const result = await this.query(`
        SELECT AVG(EXTRACT(EPOCH FROM (c.created_at - v.first_detected))/86400) as avg_days
        FROM vulnerabilities v
        JOIN comments c ON v.id = c.vulnerability_id
        WHERE c.comment_type = 'triage'
          AND v.first_detected IS NOT NULL
          AND c.created_at IS NOT NULL
          AND c.created_at = (
            SELECT MIN(created_at)
            FROM comments
            WHERE vulnerability_id = v.id
            AND comment_type = 'triage'
          )
      `);

      const avgDays = result.rows[0]?.avg_days;
      return avgDays ? Math.round(parseFloat(avgDays) * 10) / 10 : 0; // Round to 1 decimal
    } catch (error) {
      logger.error('Error calculating avg triage time:', error);
      return 0;
    }
  }

  private async calculateEscalationRate(): Promise<number> {
    try {
      const result = await this.query(`
        WITH escalation_stats AS (
          SELECT
            COUNT(DISTINCT v.id) as total_vulnerabilities,
            COUNT(DISTINCT e.vulnerability_id) as escalated_vulnerabilities
          FROM vulnerabilities v
          LEFT JOIN escalations e ON v.id = e.vulnerability_id
          WHERE v.severity IN ('CRITICAL', 'HIGH') -- Only consider high-impact vulnerabilities
        )
        SELECT
          CASE
            WHEN total_vulnerabilities > 0
            THEN (escalated_vulnerabilities::float / total_vulnerabilities::float) * 100
            ELSE 0
          END as escalation_rate
        FROM escalation_stats
      `);

      const rate = result.rows[0]?.escalation_rate;
      return rate ? Math.round(parseFloat(rate) * 10) / 10 : 0; // Round to 1 decimal
    } catch (error) {
      logger.error('Error calculating escalation rate:', error);
      return 0;
    }
  }
}
