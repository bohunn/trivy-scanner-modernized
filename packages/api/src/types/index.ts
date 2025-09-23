// Copy types from scanner - we'll keep them in sync
export interface Vulnerability {
  id?: number;
  cve_id: string;
  package_name: string;
  package_version?: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  title?: string;
  description?: string;
  primary_url?: string;
  published_date?: Date;
  fixed_version?: string;
  scanner_type: string;
  first_detected: Date;
  last_seen: Date;
}

export interface Scan {
  id?: number;
  namespace: string;
  scan_label: string;
  status: 'running' | 'completed' | 'failed';
  started_at: Date;
  completed_at?: Date;
  trivy_version?: string;
  scan_config?: any;
}

export interface Workload {
  id?: number;
  scan_id: number;
  namespace: string;
  name: string;
  kind: 'Deployment' | 'StatefulSet' | 'Pod' | 'CronJob';
  image_name?: string;
  image_created?: Date;
  base_image_created?: Date;
  created_at: Date;
}

export interface VulnerabilityInstance {
  id?: number;
  vulnerability_id: number;
  workload_id: number;
  scan_id: number;
  status: 'open' | 'resolved' | 'false_positive' | 'accepted_risk';
  created_at: Date;
}

export interface Comment {
  id?: number;
  vulnerability_id: number;
  author: string;
  comment: string;
  comment_type: 'triage' | 'escalation' | 'resolution';
  created_at: Date;
}

export interface Escalation {
  id?: number;
  vulnerability_id: number;
  escalation_level: number;
  escalated_at: Date;
  escalated_by?: string;
  reason?: string;
  ms_teams_message_id?: string;
  status: 'pending' | 'acknowledged' | 'resolved';
}

// API-specific types
export interface VulnerabilityListQuery {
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
  critical_sla_compliance: number; // percentage
  high_sla_compliance: number; // percentage
  overdue_critical: number;
  overdue_high: number;
  avg_time_to_triage: number; // hours
  escalation_rate: number; // percentage
}

export interface TeamsNotificationPayload {
  title: string;
  summary: string;
  sections: Array<{
    activityTitle: string;
    activitySubtitle?: string;
    facts: Array<{
      name: string;
      value: string;
    }>;
  }>;
  potentialAction?: Array<{
    '@type': string;
    name: string;
    target: string[];
  }>;
}