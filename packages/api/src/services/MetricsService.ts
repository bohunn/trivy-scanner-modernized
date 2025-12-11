import { Pool } from 'pg';
import { BaseRepository } from '../repositories/BaseRepository';
import {
  DashboardMetrics,
  VulnerabilityTrend,
  SLAMetrics
} from '@trivy-scanner/types';
import { SqlParams } from '../types/express';

export class MetricsService extends BaseRepository {
  constructor(pool?: Pool) {
    super(pool);
  }

  /**
   * Active vulnerability status filter - used consistently across dashboard queries
   * Active = vulnerabilities that require attention (not resolved or false positive)
   */
  private static readonly ACTIVE_STATUSES = ['open', 'triaged', 'accepted_risk'];

  /**
   * Base query for active vulnerabilities with workload association
   * This ensures consistency between pie chart and heatmap counts
   */
  private getActiveVulnerabilitiesBaseQuery(): string {
    return `
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE vi.status IN ('open', 'triaged', 'accepted_risk')
    `;
  }

  /**
   * Get dashboard metrics
   */
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    // Get vulnerability counts - uses same base query as heatmap for consistency
    const vulnCounts = await this.queryOne<{
      total: string;
      critical: string;
      high: string;
      medium: string;
      low: string;
      unknown: string;
    }>(
      `
      SELECT
        COUNT(DISTINCT v.id) as total,
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' THEN v.id END) as critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' THEN v.id END) as high,
        COUNT(DISTINCT CASE WHEN v.severity = 'MEDIUM' THEN v.id END) as medium,
        COUNT(DISTINCT CASE WHEN v.severity = 'LOW' THEN v.id END) as low,
        COUNT(DISTINCT CASE WHEN v.severity = 'UNKNOWN' THEN v.id END) as unknown
      ${this.getActiveVulnerabilitiesBaseQuery()}
      `,
      []
    );

    // Get status counts - includes workload join for consistency
    const statusCounts = await this.queryOne<{
      open: string;
      triaged: string;
      resolved: string;
      false_positive: string;
      accepted_risk: string;
    }>(
      `
      SELECT
        COUNT(DISTINCT CASE WHEN vi.status = 'open' THEN v.id END) as open,
        COUNT(DISTINCT CASE WHEN vi.status = 'triaged' THEN v.id END) as triaged,
        COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved,
        COUNT(DISTINCT CASE WHEN vi.status = 'false_positive' THEN v.id END) as false_positive,
        COUNT(DISTINCT CASE WHEN vi.status = 'accepted_risk' THEN v.id END) as accepted_risk
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      `,
      []
    );

    // Get recent scan count
    const recentScans = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(*) as count
      FROM scans
      WHERE started_at >= NOW() - INTERVAL '7 days'
      `,
      []
    );

    // Get active escalations count
    const activeEscalations = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(*) as count
      FROM escalations
      WHERE status != 'resolved'
      `,
      []
    );

    // Calculate average resolution time
    const avgResolutionTime = await this.calculateAvgResolutionTimeDays();

    // Get auto-resolved count (last 7 days)
    const autoResolved = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(DISTINCT vulnerability_id) as count
      FROM vulnerability_instances
      WHERE resolution_type = 'auto'
        AND resolved_at >= NOW() - INTERVAL '7 days'
      `,
      []
    );

    // Get manually resolved count (last 7 days)
    const manuallyResolved = await this.queryOne<{ count: string }>(
      `
      SELECT COUNT(DISTINCT vulnerability_id) as count
      FROM vulnerability_instances
      WHERE resolution_type = 'manual'
        AND resolved_at >= NOW() - INTERVAL '7 days'
      `,
      []
    );

    return {
      total_vulnerabilities: parseInt(vulnCounts?.total || '0'),
      total_active_vulnerabilities: parseInt(vulnCounts?.total || '0'),
      by_severity: {
        CRITICAL: parseInt(vulnCounts?.critical || '0'),
        HIGH: parseInt(vulnCounts?.high || '0'),
        MEDIUM: parseInt(vulnCounts?.medium || '0'),
        LOW: parseInt(vulnCounts?.low || '0'),
        UNKNOWN: parseInt(vulnCounts?.unknown || '0')
      },
      by_status: {
        open: parseInt(statusCounts?.open || '0'),
        triaged: parseInt(statusCounts?.triaged || '0'),
        resolved: parseInt(statusCounts?.resolved || '0'),
        false_positive: parseInt(statusCounts?.false_positive || '0'),
        accepted_risk: parseInt(statusCounts?.accepted_risk || '0')
      },
      recent_scans: parseInt(recentScans?.count || '0'),
      active_escalations: parseInt(activeEscalations?.count || '0'),
      avg_resolution_time_days: avgResolutionTime,
      auto_resolved_last_7_days: parseInt(autoResolved?.count || '0'),
      manually_resolved_last_7_days: parseInt(manuallyResolved?.count || '0')
    };
  }

  /**
   * Get vulnerability trends
   */
  async getDashboardVulnerabilityTrends(days: number = 30): Promise<VulnerabilityTrend[]> {
    const trends = await this.queryMany<VulnerabilityTrend>(
      `
      WITH date_series AS (
        SELECT generate_series(
          CURRENT_DATE - INTERVAL '${days} days',
          CURRENT_DATE,
          INTERVAL '1 day'
        )::date AS date
      )
      SELECT
        ds.date::text as date,
        COUNT(DISTINCT CASE WHEN v.first_detected::date <= ds.date AND (v.last_seen::date >= ds.date OR v.last_seen IS NULL) THEN v.id END) as total,
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' AND v.first_detected::date <= ds.date AND (v.last_seen::date >= ds.date OR v.last_seen IS NULL) THEN v.id END) as critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' AND v.first_detected::date <= ds.date AND (v.last_seen::date >= ds.date OR v.last_seen IS NULL) THEN v.id END) as high,
        COUNT(DISTINCT CASE WHEN v.severity = 'MEDIUM' AND v.first_detected::date <= ds.date AND (v.last_seen::date >= ds.date OR v.last_seen IS NULL) THEN v.id END) as medium,
        COUNT(DISTINCT CASE WHEN v.severity = 'LOW' AND v.first_detected::date <= ds.date AND (v.last_seen::date >= ds.date OR v.last_seen IS NULL) THEN v.id END) as low
      FROM date_series ds
      CROSS JOIN vulnerabilities v
      GROUP BY ds.date
      ORDER BY ds.date ASC
      `,
      []
    );

    return trends;
  }

  /**
   * Get SLA metrics
   * All queries include workload join for consistency with dashboard
   */
  async getSLAMetrics(): Promise<SLAMetrics> {
    const criticalSLA = await this.queryOne<{ compliant: string; total: string }>(
      `
      SELECT
        COUNT(CASE WHEN EXTRACT(EPOCH FROM (COALESCE(resolved_at, NOW()) - v.first_detected)) / 86400 <= 7 THEN 1 END) as compliant,
        COUNT(*) as total
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.severity = 'CRITICAL'
        AND v.first_detected >= NOW() - INTERVAL '30 days'
      `,
      []
    );

    const highSLA = await this.queryOne<{ compliant: string; total: string }>(
      `
      SELECT
        COUNT(CASE WHEN EXTRACT(EPOCH FROM (COALESCE(resolved_at, NOW()) - v.first_detected)) / 86400 <= 30 THEN 1 END) as compliant,
        COUNT(*) as total
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.severity = 'HIGH'
        AND v.first_detected >= NOW() - INTERVAL '30 days'
      `,
      []
    );

    // Overdue counts only actionable items (open, triaged) - not accepted_risk
    const overdue = await this.queryOne<{ critical: string; high: string }>(
      `
      SELECT
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' AND EXTRACT(EPOCH FROM (NOW() - v.first_detected)) / 86400 > 7 THEN v.id END) as critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' AND EXTRACT(EPOCH FROM (NOW() - v.first_detected)) / 86400 > 30 THEN v.id END) as high
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE vi.status IN ('open', 'triaged')
      `,
      []
    );

    const avgTimeToTriage = await this.calculateAvgTimeToTriageDays();
    const escalationRate = await this.calculateEscalationRate();

    return {
      critical_sla_compliance: criticalSLA?.total ?
        (parseInt(criticalSLA.compliant) / parseInt(criticalSLA.total)) * 100 : 0,
      high_sla_compliance: highSLA?.total ?
        (parseInt(highSLA.compliant) / parseInt(highSLA.total)) * 100 : 0,
      overdue_critical: parseInt(overdue?.critical || '0'),
      overdue_high: parseInt(overdue?.high || '0'),
      avg_time_to_triage: avgTimeToTriage,
      escalation_rate: escalationRate
    };
  }

  /**
   * Get namespace comparison report (heatmap data)
   * Uses same base query as dashboard metrics for consistency
   */
  async getNamespaceComparisonReport(): Promise<any[]> {
    const report = await this.queryMany(
      `
      SELECT
        w.namespace,
        COUNT(DISTINCT v.id) as total_vulnerabilities,
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' THEN v.id END) as critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' THEN v.id END) as high,
        COUNT(DISTINCT CASE WHEN v.severity = 'MEDIUM' THEN v.id END) as medium,
        COUNT(DISTINCT CASE WHEN v.severity = 'LOW' THEN v.id END) as low,
        COUNT(DISTINCT CASE WHEN vi.status = 'open' THEN v.id END) as open
      ${this.getActiveVulnerabilitiesBaseQuery()}
      GROUP BY w.namespace
      ORDER BY critical DESC, high DESC, medium DESC, low DESC
      `,
      []
    );

    return report;
  }

  /**
   * Get vulnerability report
   */
  async getVulnerabilityReport(params: {
    startDate?: Date;
    endDate?: Date;
    severities?: string[];
    namespace?: string;
    namespaces?: string[];
  }): Promise<{ summary: any; vulnerabilities: any[] }> {
    const conditions: string[] = [];
    const queryParams: SqlParams = [];
    let paramIndex = 1;

    if (params.startDate) {
      conditions.push(`v.first_detected >= $${paramIndex++}`);
      queryParams.push(params.startDate);
    }

    if (params.endDate) {
      conditions.push(`v.first_detected <= $${paramIndex++}`);
      queryParams.push(params.endDate);
    }

    if (params.severities && params.severities.length > 0) {
      conditions.push(`v.severity = ANY($${paramIndex++})`);
      queryParams.push(params.severities);
    }

    if (params.namespace) {
      conditions.push(`w.namespace = $${paramIndex++}`);
      queryParams.push(params.namespace);
    }

    if (params.namespaces && params.namespaces.length > 0) {
      conditions.push(`w.namespace = ANY($${paramIndex++})`);
      queryParams.push(params.namespaces);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const vulnerabilities = await this.queryMany(
      `
      SELECT
        v.cve_id,
        v.package_name,
        v.package_version,
        v.severity,
        v.title,
        v.first_detected,
        v.last_seen,
        vi.status,
        vi.resolved_at,
        w.namespace,
        w.name as workload_name,
        w.kind as workload_kind
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      ${whereClause}
      ORDER BY v.severity, v.first_detected DESC
      `,
      queryParams
    );

    // Calculate summary
    const summary = {
      total: vulnerabilities.length,
      by_severity: {
        CRITICAL: vulnerabilities.filter(v => v.severity === 'CRITICAL').length,
        HIGH: vulnerabilities.filter(v => v.severity === 'HIGH').length,
        MEDIUM: vulnerabilities.filter(v => v.severity === 'MEDIUM').length,
        LOW: vulnerabilities.filter(v => v.severity === 'LOW').length,
        UNKNOWN: vulnerabilities.filter(v => v.severity === 'UNKNOWN').length
      },
      by_status: {
        open: vulnerabilities.filter(v => !v.status || v.status === 'open').length,
        resolved: vulnerabilities.filter(v => v.status === 'resolved').length,
        false_positive: vulnerabilities.filter(v => v.status === 'false_positive').length,
        accepted_risk: vulnerabilities.filter(v => v.status === 'accepted_risk').length
      }
    };

    return { summary, vulnerabilities };
  }

  /**
   * Get compliance report
   */
  async getComplianceReport(): Promise<any> {
    const compliance = await this.queryOne(
      `
      SELECT
        COUNT(DISTINCT v.id) as total_vulnerabilities,
        COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved,
        COUNT(DISTINCT CASE WHEN vi.status = 'accepted_risk' THEN v.id END) as accepted_risk,
        COUNT(DISTINCT CASE WHEN vi.status = 'false_positive' THEN v.id END) as false_positive,
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' AND (vi.status = 'open' OR vi.status IS NULL) THEN v.id END) as open_critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' AND (vi.status = 'open' OR vi.status IS NULL) THEN v.id END) as open_high,
        ROUND(
          100.0 * COUNT(DISTINCT CASE WHEN vi.status IN ('resolved', 'accepted_risk', 'false_positive') THEN v.id END) /
          NULLIF(COUNT(DISTINCT v.id), 0),
          2
        ) as compliance_percentage
      FROM vulnerabilities v
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      `,
      []
    );

    return compliance;
  }

  /**
   * Get executive summary report
   */
  async getExecutiveSummaryReport(): Promise<any> {
    const [metrics, trends, sla, compliance] = await Promise.all([
      this.getDashboardMetrics(),
      this.getDashboardVulnerabilityTrends(7),
      this.getSLAMetrics(),
      this.getComplianceReport()
    ]);

    return {
      metrics,
      trends,
      sla,
      compliance,
      generated_at: new Date().toISOString()
    };
  }

  /**
   * Calculate average resolution time in days
   */
  private async calculateAvgResolutionTimeDays(): Promise<number> {
    const result = await this.queryOne<{ avg_days: string }>(
      `
      SELECT
        AVG(EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected)) / 86400) as avg_days
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      WHERE vi.status = 'resolved'
        AND vi.resolved_at IS NOT NULL
        AND v.first_detected >= NOW() - INTERVAL '30 days'
      `,
      []
    );

    return Math.round(parseFloat(result?.avg_days || '0'));
  }

  /**
   * Calculate average time to triage in days
   */
  private async calculateAvgTimeToTriageDays(): Promise<number> {
    const result = await this.queryOne<{ avg_hours: string }>(
      `
      SELECT
        AVG(EXTRACT(EPOCH FROM (td.created_at - v.first_detected)) / 3600) as avg_hours
      FROM vulnerabilities v
      JOIN triage_decisions td ON v.id = td.vulnerability_id
      WHERE td.created_at >= NOW() - INTERVAL '30 days'
      `,
      []
    );

    return Math.round(parseFloat(result?.avg_hours || '0'));
  }

  /**
   * Get vulnerability trends for reporting
   */
  async getVulnerabilityTrends(params: {
    days: number;
    granularity: 'daily' | 'weekly' | 'monthly';
    namespace?: string;
  }): Promise<any[]> {
    const intervalMap = {
      daily: '1 day',
      weekly: '1 week',
      monthly: '1 month'
    };

    const namespaceCondition = params.namespace ? 'AND w.namespace = $2' : '';
    const queryParams: SqlParams = [params.days];
    if (params.namespace) {
      queryParams.push(params.namespace);
    }

    const trends = await this.queryMany(
      `
      WITH date_series AS (
        SELECT generate_series(
          CURRENT_DATE - INTERVAL '${params.days} days',
          CURRENT_DATE,
          INTERVAL '${intervalMap[params.granularity]}'
        )::date AS date
      )
      SELECT
        ds.date::text as date,
        COUNT(DISTINCT v.id) as new_vulnerabilities,
        COUNT(DISTINCT CASE WHEN vi.status = 'resolved' THEN v.id END) as resolved,
        COUNT(DISTINCT CASE WHEN v.severity = 'CRITICAL' THEN v.id END) as critical,
        COUNT(DISTINCT CASE WHEN v.severity = 'HIGH' THEN v.id END) as high,
        COUNT(DISTINCT CASE WHEN v.severity = 'MEDIUM' THEN v.id END) as medium,
        COUNT(DISTINCT CASE WHEN v.severity = 'LOW' THEN v.id END) as low
      FROM date_series ds
      LEFT JOIN vulnerabilities v ON v.first_detected::date = ds.date
      LEFT JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      LEFT JOIN workloads w ON vi.workload_id = w.id
      WHERE 1=1 ${namespaceCondition}
      GROUP BY ds.date
      ORDER BY ds.date ASC
      `,
      queryParams
    );

    return trends;
  }

  /**
   * Get risk assessment report
   */
  async getRiskAssessmentReport(params: {
    namespace?: string;
    startDate: Date;
    endDate: Date;
  }): Promise<any> {
    const namespaceCondition = params.namespace ? 'AND w.namespace = $3' : '';
    const queryParams: SqlParams = [params.startDate, params.endDate];
    if (params.namespace) {
      queryParams.push(params.namespace);
    }

    const riskData = await this.queryMany(
      `
      SELECT
        v.severity,
        v.cvss_score,
        COUNT(DISTINCT v.id) as count,
        COUNT(DISTINCT w.id) as affected_workloads,
        COUNT(DISTINCT w.namespace) as affected_namespaces,
        AVG(EXTRACT(EPOCH FROM (NOW() - v.first_detected)) / 86400)::int as avg_age_days
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.first_detected BETWEEN $1 AND $2
        AND (vi.status = 'open' OR vi.status IS NULL)
        ${namespaceCondition}
      GROUP BY v.severity, v.cvss_score
      ORDER BY v.severity, v.cvss_score DESC
      `,
      queryParams
    );

    const topRisks = await this.queryMany(
      `
      SELECT
        v.cve_id,
        v.severity,
        v.cvss_score,
        v.title,
        COUNT(DISTINCT w.id) as affected_workloads,
        array_agg(DISTINCT w.namespace) as namespaces
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.first_detected BETWEEN $1 AND $2
        AND (vi.status = 'open' OR vi.status IS NULL)
        AND v.severity IN ('CRITICAL', 'HIGH')
        ${namespaceCondition}
      GROUP BY v.id, v.cve_id, v.severity, v.cvss_score, v.title
      ORDER BY v.severity, affected_workloads DESC
      LIMIT 10
      `,
      queryParams
    );

    return {
      risk_distribution: riskData,
      top_risks: topRisks,
      generated_at: new Date().toISOString()
    };
  }

  /**
   * Get SLA performance report
   */
  async getSLAPerformanceReport(params: {
    namespace?: string;
    startDate: Date;
    endDate: Date;
  }): Promise<any> {
    const namespaceCondition = params.namespace ? 'AND w.namespace = $3' : '';
    const queryParams: SqlParams = [params.startDate, params.endDate];
    if (params.namespace) {
      queryParams.push(params.namespace);
    }

    const slaData = await this.queryOne(
      `
      SELECT
        COUNT(DISTINCT CASE
          WHEN v.severity = 'CRITICAL' AND
               vi.status = 'resolved' AND
               EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected)) / 86400 <= 7
          THEN v.id END) as critical_within_sla,
        COUNT(DISTINCT CASE
          WHEN v.severity = 'CRITICAL'
          THEN v.id END) as total_critical,
        COUNT(DISTINCT CASE
          WHEN v.severity = 'HIGH' AND
               vi.status = 'resolved' AND
               EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected)) / 86400 <= 30
          THEN v.id END) as high_within_sla,
        COUNT(DISTINCT CASE
          WHEN v.severity = 'HIGH'
          THEN v.id END) as total_high,
        AVG(CASE
          WHEN v.severity = 'CRITICAL' AND vi.status = 'resolved'
          THEN EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected)) / 86400
          ELSE NULL END)::numeric(10,2) as avg_critical_resolution_days,
        AVG(CASE
          WHEN v.severity = 'HIGH' AND vi.status = 'resolved'
          THEN EXTRACT(EPOCH FROM (vi.resolved_at - v.first_detected)) / 86400
          ELSE NULL END)::numeric(10,2) as avg_high_resolution_days
      FROM vulnerabilities v
      JOIN vulnerability_instances vi ON v.id = vi.vulnerability_id
      JOIN workloads w ON vi.workload_id = w.id
      WHERE v.first_detected BETWEEN $1 AND $2
        ${namespaceCondition}
      `,
      queryParams
    );

    return {
      critical_sla_compliance: slaData?.total_critical > 0 ?
        Math.round((slaData.critical_within_sla / slaData.total_critical) * 100) : 0,
      high_sla_compliance: slaData?.total_high > 0 ?
        Math.round((slaData.high_within_sla / slaData.total_high) * 100) : 0,
      avg_critical_resolution_days: parseFloat(slaData?.avg_critical_resolution_days || '0'),
      avg_high_resolution_days: parseFloat(slaData?.avg_high_resolution_days || '0'),
      total_critical: parseInt(slaData?.total_critical || '0'),
      total_high: parseInt(slaData?.total_high || '0'),
      generated_at: new Date().toISOString()
    };
  }

  /**
   * Convert data to CSV format
   */
  convertToCSV(data: any[]): string {
    if (!data || data.length === 0) {
      return '';
    }

    // Get headers from first object
    const headers = Object.keys(data[0]);
    const csvHeaders = headers.join(',');

    // Convert each row to CSV
    const csvRows = data.map(row => {
      return headers.map(header => {
        const value = row[header];
        // Escape quotes and wrap in quotes if contains comma or newline
        if (value === null || value === undefined) {
          return '';
        }
        const stringValue = String(value);
        if (stringValue.includes(',') || stringValue.includes('\n') || stringValue.includes('"')) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        return stringValue;
      }).join(',');
    });

    return [csvHeaders, ...csvRows].join('\n');
  }

  /**
   * Calculate escalation rate
   */
  private async calculateEscalationRate(): Promise<number> {
    const result = await this.queryOne<{ escalated: string; total: string }>(
      `
      SELECT
        COUNT(DISTINCT CASE WHEN e.id IS NOT NULL THEN v.id END) as escalated,
        COUNT(DISTINCT v.id) as total
      FROM vulnerabilities v
      LEFT JOIN escalations e ON v.id = e.vulnerability_id
      WHERE v.first_detected >= NOW() - INTERVAL '30 days'
      `,
      []
    );

    if (!result?.total || result.total === '0') {
      return 0;
    }

    return Math.round((parseInt(result.escalated) / parseInt(result.total)) * 100);
  }
}