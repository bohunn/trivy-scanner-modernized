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
  image_tag?: string;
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
  total_active_vulnerabilities?: number;  // New field for active vulnerabilities only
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

export interface TriageSession {
  id: number;
  session_date: string;
  status: 'PREPARING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  attendees?: string[];
  notes?: string;
  prep_completed_at?: string;
  session_started_at?: string;
  prep_lead?: string;
  prep_notes?: string;
  vulnerabilities_reviewed: number;
  vulnerabilities_flagged: number;
  bulk_operations_planned: number;
  session_duration_minutes?: number;
  prep_duration_minutes?: number;
  created_at: string;
  updated_at: string;
  decisions_count?: number;
  decisions?: TriageDecision[];
}

export interface TriageDecision {
  id: number;
  session_id: number;
  vulnerability_id: number;
  decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
  assigned_to?: string;
  target_date?: string;
  notes?: string;
  created_at: string;
  cve_id?: string;
  package_name?: string;
  package_version?: string;
  severity?: string;
  title?: string;
  description?: string;
  primary_url?: string;
  fixed_version?: string;
  affected_instances?: number;
  affected_workloads?: number;
  remediation_id?: number;
  remediation_status?: 'planned' | 'in_progress' | 'completed' | 'abandoned';
  remediation_priority?: 'critical' | 'high' | 'medium' | 'low';
  remediation_completed_at?: string;
  remediation_completion_method?: 'auto_resolved' | 'manual' | 'version_upgrade';
  remediation_updated_at?: string;
  workloads?: Workload[];
}

export interface TriageReport {
  report_date: string;
  date_range: number;
  namespace: string;
  new_cves: Array<Vulnerability & { affected_workloads: number }>;
  overdue_resolutions: Array<Vulnerability & { affected_workloads: number; marked_resolved_at: string }>;
  active_escalations: Array<Escalation & { vulnerability: Vulnerability }>;
  summary: {
    new_cves_count: number;
    overdue_resolutions_count: number;
    active_escalations_count: number;
    critical_count: number;
  };
}

// Enhanced Triage System Types
export interface TriagePreparation {
  id?: number;
  session_id: number;
  vulnerability_id: number;
  prep_status: 'pending' | 'reviewed' | 'flagged' | 'bulk_candidate' | 'needs_discussion';
  prep_notes?: string;
  preliminary_decision?: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
  priority_flag: 'low' | 'medium' | 'high' | 'critical';
  prep_by: string;
  prep_at: string;
  cve_id?: string;
  package_name?: string;
  severity?: string;
  title?: string;
  workloads?: Array<{
    id: number;
    name: string;
    namespace: string;
    kind: string;
    image_name?: string;
  }>;
}

export interface TriageBulkPlan {
  id?: number;
  session_id: number;
  name: string;
  description?: string;
  filters: {
    severity?: string[];
    namespace?: string[];
    scanner_type?: string[];
    package_name?: string[];
  };
  estimated_count: number;
  actual_count: number;
  status: 'planned' | 'ready' | 'executed' | 'cancelled';
  action: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
  metadata?: {
    reason?: string;
    assigned_to?: string;
    target_date?: string;
  };
  created_during_prep: boolean;
  executed_at?: string;
  executed_by?: string;
  created_at: string;
}

export interface TriageBulkOperation {
  id?: number;
  session_id: number;
  bulk_plan_id: number;
  vulnerability_ids: number[];
  operation_type: string;
  metadata?: any;
  executed_by: string;
  executed_at: string;
}

export interface TriageSessionMetrics {
  session_id: number;
  total_vulnerabilities: number;
  decisions_made: number;
  bulk_operations_count: number;
  individual_decisions_count: number;
  prep_duration_minutes?: number;
  session_duration_minutes?: number;
  efficiency_score?: number;
  prep_completion_rate?: number;
  decision_breakdown?: {
    accept_risk?: number;
    escalate?: number;
    remediate?: number;
    false_positive?: number;
  };
  calculated_at: string;
}