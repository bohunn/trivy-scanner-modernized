export interface Vulnerability {
  id: number;
  cve_id: string;
  package_name: string;
  package_version?: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  title?: string;
  description?: string;
  primary_url?: string;
  published_date?: string;
  fixed_version?: string;
  scanner_type: string;
  first_detected: string;
  last_seen: string;
  affected_workloads?: number;
  workloads?: Workload[];
}

export interface Workload {
  id: number;
  scan_id: number;
  namespace: string;
  name: string;
  kind: 'Deployment' | 'StatefulSet' | 'Pod' | 'CronJob';
  image_name?: string;
  image_created?: string;
  base_image_created?: string;
  created_at: string;
  instance_status?: string;
}

export interface Comment {
  id: number;
  vulnerability_id: number;
  author: string;
  comment: string;
  comment_type: 'triage' | 'escalation' | 'resolution';
  created_at: string;
}

export interface Escalation {
  id: number;
  vulnerability_id: number;
  escalation_level: number;
  escalated_at: string;
  escalated_by?: string;
  reason?: string;
  status: 'pending' | 'acknowledged' | 'resolved';
  vulnerability?: Vulnerability;
}

export interface Scan {
  id: number;
  namespace: string;
  scan_label: string;
  status: 'running' | 'completed' | 'failed';
  started_at: string;
  completed_at?: string;
  trivy_version?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

export interface DashboardMetrics {
  total_vulnerabilities: number;
  by_severity: {
    CRITICAL: number;
    HIGH: number;
    MEDIUM: number;
    LOW: number;
    UNKNOWN: number;
  };
  by_status: {
    open: number;
    resolved: number;
    false_positive: number;
    accepted_risk: number;
  };
  recent_scans: number;
  active_escalations: number;
  avg_resolution_time_days: number;
}

export interface VulnerabilityTrend {
  date: string;
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface SLAMetrics {
  critical_sla_compliance: number;
  high_sla_compliance: number;
  overdue_critical: number;
  overdue_high: number;
  avg_time_to_triage: number;
  escalation_rate: number;
}

export interface VulnerabilityFilters {
  severity?: string[];
  status?: string[];
  namespace?: string;
  scanner_type?: string;
  search?: string;
  page?: number;
  limit?: number;
  sort_by?: 'severity' | 'first_detected' | 'last_seen' | 'cve_id';
  sort_order?: 'asc' | 'desc';
}