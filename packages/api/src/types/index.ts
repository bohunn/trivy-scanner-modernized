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
  total_active_vulnerabilities: number;  // New field for active vulnerabilities only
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

// Enhanced Triage System Types
export interface TriageSession {
  id?: number;
  session_date: Date;
  status: 'PREPARING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  attendees?: string[];
  notes?: string;
  prep_completed_at?: Date;
  session_started_at?: Date;
  prep_lead?: string;
  prep_notes?: string;
  vulnerabilities_reviewed: number;
  vulnerabilities_flagged: number;
  bulk_operations_planned: number;
  session_duration_minutes?: number;
  prep_duration_minutes?: number;
  created_at: Date;
  updated_at: Date;
}

export interface TriagePreparation {
  id?: number;
  session_id: number;
  vulnerability_id: number;
  prep_status: 'pending' | 'reviewed' | 'flagged' | 'bulk_candidate' | 'needs_discussion';
  prep_notes?: string;
  preliminary_decision?: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
  priority_flag: 'low' | 'medium' | 'high' | 'critical';
  prep_by: string;
  prep_at: Date;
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
    target_date?: Date;
  };
  created_during_prep: boolean;
  executed_at?: Date;
  executed_by?: string;
  created_at: Date;
}

export interface TriageBulkOperation {
  id?: number;
  session_id: number;
  bulk_plan_id: number;
  vulnerability_ids: number[];
  operation_type: string;
  metadata?: any;
  executed_by: string;
  executed_at: Date;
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
  calculated_at: Date;
}

export interface TriageDecision {
  id?: number;
  session_id: number;
  vulnerability_id: number;
  decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
  assigned_to?: string;
  target_date?: Date;
  notes?: string;
  created_at: Date;
}