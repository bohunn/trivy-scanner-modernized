import { Pool, PoolClient } from 'pg';
import {
  Vulnerability,
  VulnerabilityInstance,
  Workload,
  Scan,
  Comment,
  Escalation,
  VulnerabilityListQuery,
  PaginatedResponse,
  DashboardMetrics,
  VulnerabilityTrend,
  SLAMetrics
} from '../types';

export class ApiDatabase {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner',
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
  async getVulnerabilities(query: VulnerabilityListQuery): Promise<PaginatedResponse<Vulnerability & { affected_workloads: number }>> {
    const {
      severity = [],
      status = [],
      namespace,
      scanner_type,
      search,
      page = 1,
      limit = 50,
      sort_by = 'first_detected',
      sort_order = 'desc'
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
      conditions.push(`(v.cve_id ILIKE $${paramIndex} OR v.package_name ILIKE $${paramIndex} OR v.title ILIKE $${paramIndex})`);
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
        COUNT(DISTINCT vi.workload_id) as affected_workloads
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
        has_prev: page > 1
      }
    };
  }

  async getVulnerabilityById(id: number): Promise<Vulnerability & { workloads: Workload[] } | null> {
    const vulnResult = await this.query('SELECT * FROM vulnerabilities WHERE id = $1', [id]);

    if (vulnResult.rows.length === 0) {
      return null;
    }

    const workloadsResult = await this.query(`
      SELECT w.*, vi.status as instance_status
      FROM workloads w
      JOIN vulnerability_instances vi ON w.id = vi.workload_id
      WHERE vi.vulnerability_id = $1
    `, [id]);

    return {
      ...vulnResult.rows[0],
      workloads: workloadsResult.rows
    };
  }

  async updateVulnerabilityStatus(id: number, status: string): Promise<boolean> {
    const result = await this.query(`
      UPDATE vulnerability_instances
      SET status = $1
      WHERE vulnerability_id = $2
    `, [status, id]);

    return result.rowCount > 0;
  }

  // Comments operations
  async getVulnerabilityComments(vulnerabilityId: number): Promise<Comment[]> {
    const result = await this.query(`
      SELECT * FROM comments
      WHERE vulnerability_id = $1
      ORDER BY created_at DESC
    `, [vulnerabilityId]);

    return result.rows;
  }

  async addComment(comment: Omit<Comment, 'id' | 'created_at'>): Promise<number> {
    const result = await this.query(`
      INSERT INTO comments (vulnerability_id, author, comment, comment_type, created_at)
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING id
    `, [comment.vulnerability_id, comment.author, comment.comment, comment.comment_type]);

    return result.rows[0].id;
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
        title: row.title
      } as Vulnerability
    }));
  }

  async createEscalation(escalation: Omit<Escalation, 'id' | 'escalated_at'>): Promise<number> {
    const result = await this.query(`
      INSERT INTO escalations (vulnerability_id, escalation_level, escalated_by, reason, status, escalated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      RETURNING id
    `, [
      escalation.vulnerability_id,
      escalation.escalation_level,
      escalation.escalated_by,
      escalation.reason,
      escalation.status
    ]);

    return result.rows[0].id;
  }

  async updateEscalation(id: number, updates: Partial<Pick<Escalation, 'status' | 'ms_teams_message_id'>>): Promise<boolean> {
    const setClause = Object.keys(updates).map((key, index) => `${key} = $${index + 2}`).join(', ');
    const values = [id, ...Object.values(updates)];

    const result = await this.query(`
      UPDATE escalations
      SET ${setClause}
      WHERE id = $1
    `, values);

    return result.rowCount > 0;
  }

  // Dashboard metrics
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const [severityResult, statusResult, scansResult, escalationsResult] = await Promise.all([
      this.query(`
        SELECT severity, COUNT(*) as count
        FROM vulnerabilities
        GROUP BY severity
      `),
      this.query(`
        SELECT status, COUNT(*) as count
        FROM vulnerability_instances
        GROUP BY status
      `),
      this.query(`
        SELECT COUNT(*) as count
        FROM scans
        WHERE started_at > NOW() - INTERVAL '7 days'
      `),
      this.query(`
        SELECT COUNT(*) as count
        FROM escalations
        WHERE status = 'pending'
      `)
    ]);

    const severityMap = severityResult.rows.reduce((acc: any, row: any) => {
      acc[row.severity] = parseInt(row.count);
      return acc;
    }, {});

    const statusMap = statusResult.rows.reduce((acc: any, row: any) => {
      acc[row.status] = parseInt(row.count);
      return acc;
    }, {});

    return {
      total_vulnerabilities: Object.values(severityMap).reduce((sum: number, count: any) => sum + count, 0) as number,
      by_severity: {
        CRITICAL: severityMap.CRITICAL || 0,
        HIGH: severityMap.HIGH || 0,
        MEDIUM: severityMap.MEDIUM || 0,
        LOW: severityMap.LOW || 0,
        UNKNOWN: severityMap.UNKNOWN || 0
      },
      by_status: {
        open: statusMap.open || 0,
        resolved: statusMap.resolved || 0,
        false_positive: statusMap.false_positive || 0,
        accepted_risk: statusMap.accepted_risk || 0
      },
      recent_scans: parseInt(scansResult.rows[0].count),
      active_escalations: parseInt(escalationsResult.rows[0].count),
      avg_resolution_time_days: 0 // TODO: Calculate this
    };
  }

  async getVulnerabilityTrends(days: number = 30): Promise<VulnerabilityTrend[]> {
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
      critical_sla_compliance: Math.max(0, 100 - (parseInt(row.overdue_critical) / totalCritical * 100)),
      high_sla_compliance: Math.max(0, 100 - (parseInt(row.overdue_high) / totalHigh * 100)),
      overdue_critical: parseInt(row.overdue_critical),
      overdue_high: parseInt(row.overdue_high),
      avg_time_to_triage: 0, // TODO: Calculate from comments
      escalation_rate: 0 // TODO: Calculate from escalations
    };
  }

  // Scans operations
  async getScans(limit: number = 20): Promise<Scan[]> {
    const result = await this.query(`
      SELECT * FROM scans
      ORDER BY started_at DESC
      LIMIT $1
    `, [limit]);

    return result.rows;
  }

  async getScanById(id: number): Promise<Scan | null> {
    const result = await this.query('SELECT * FROM scans WHERE id = $1', [id]);
    return result.rows[0] || null;
  }
}