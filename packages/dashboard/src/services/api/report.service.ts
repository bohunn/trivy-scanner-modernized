import { apiClient } from './client';

export interface ReportFilters {
  start_date?: string;
  end_date?: string;
  namespace?: string;
  namespaces?: string[];
  severity?: string[];
  format?: 'json' | 'csv' | 'pdf';
}

export interface TrendOptions {
  days?: number;
  granularity?: 'daily' | 'weekly' | 'monthly';
  namespace?: string;
}

export interface ComplianceOptions {
  framework?: 'cis' | 'nist' | 'pci-dss' | 'gdpr';
  namespace?: string;
}

export interface ExecutiveSummary {
  summary: {
    total_vulnerabilities: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    namespaces_affected: number;
    workloads_affected: number;
  };
  trends: {
    new_vulnerabilities: number;
    resolved_vulnerabilities: number;
    trend_direction: 'up' | 'down' | 'stable';
  };
  top_risks: Array<{
    cve_id: string;
    severity: string;
    affected_workloads: number;
    description: string;
  }>;
}

export interface VulnerabilityReport {
  summary: {
    total: number;
    by_severity: Record<string, number>;
    by_namespace: Record<string, number>;
  };
  vulnerabilities: Array<{
    cve_id: string;
    severity: string;
    package_name: string;
    installed_version: string;
    fixed_version?: string;
    namespace: string;
    workload_name: string;
    first_detected: string;
    last_seen: string;
  }>;
}

export interface VulnerabilityTrend {
  date: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
}

export interface ComplianceReport {
  framework: string;
  compliance_score: number;
  passed_controls: number;
  failed_controls: number;
  total_controls: number;
  details: Array<{
    control_id: string;
    control_name: string;
    status: 'pass' | 'fail' | 'not_applicable';
    findings: number;
  }>;
}

/**
 * Service for report-related API operations
 */
export const reportService = {
  /**
   * Get executive summary report
   */
  async getExecutiveSummary(filters?: Omit<ReportFilters, 'format'>): Promise<ExecutiveSummary> {
    return apiClient.get('/reports/executive-summary', filters);
  },

  /**
   * Get detailed vulnerability report
   */
  async getVulnerabilityReport(filters?: ReportFilters): Promise<VulnerabilityReport | string> {
    const response = await apiClient.get('/reports/vulnerabilities', filters);

    // If CSV format is requested, the response will be a string
    if (filters?.format === 'csv') {
      return response as string;
    }

    return response as VulnerabilityReport;
  },

  /**
   * Get vulnerability trends
   */
  async getTrends(options?: TrendOptions): Promise<VulnerabilityTrend[]> {
    return apiClient.get('/reports/trends', options);
  },

  /**
   * Get compliance report
   */
  async getComplianceReport(options?: ComplianceOptions): Promise<ComplianceReport> {
    return apiClient.get('/reports/compliance', options);
  },

  /**
   * Download report as CSV
   */
  async downloadReportCSV(reportType: 'vulnerabilities' | 'compliance', filters?: ReportFilters): Promise<string> {
    return apiClient.get(`/reports/${reportType}`, { ...filters, format: 'csv' });
  },

  /**
   * Get namespace comparison report (severity breakdown by namespace)
   */
  async getNamespaceComparison(): Promise<NamespaceComparison[]> {
    const response = await apiClient.get('/reports/namespace-comparison');
    return response.namespace_comparison;
  }
};

export interface NamespaceComparison {
  namespace: string;
  total_vulnerabilities: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  resolved: number;
  open: number;
  avg_resolution_days: number | null;
}