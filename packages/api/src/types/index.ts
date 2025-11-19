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
  created_at?: Date;
  updated_at?: Date;
}

export interface Workload {
  id?: number;
  scan_id: number;
  namespace: string;
  name: string;
  kind: 'Deployment' | 'StatefulSet' | 'Pod' | 'CronJob';
  image_name?: string;
  image_tag?: string;
  image_created?: Date;
  base_image_created?: Date;
  created_at: Date;
  last_scan_id?: number;
  updated_at?: Date;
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
  total_active_vulnerabilities: number;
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
  auto_resolved_last_7_days?: number;
  manually_resolved_last_7_days?: number;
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

export interface Remediation {
  id?: number;
  vulnerability_id: number;
  triage_decision_id?: number;
  assigned_to?: string;
  target_date?: Date;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  status: 'planned' | 'in_progress' | 'completed' | 'abandoned';
  completed_at?: Date;
  completion_method?: 'auto_resolved' | 'manual' | 'version_upgrade';
  completed_by?: string;
  notes?: string;
  created_at?: Date;
  updated_at?: Date;
}