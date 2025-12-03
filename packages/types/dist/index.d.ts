export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
export type WorkloadKind = 'Deployment' | 'StatefulSet' | 'Pod' | 'CronJob';
export type ScanStatus = 'running' | 'completed' | 'failed';
export type CommentType = 'triage' | 'escalation' | 'resolution';
export type EscalationStatus = 'pending' | 'acknowledged' | 'resolved';
export type RemediationStatus = 'planned' | 'in_progress' | 'completed' | 'abandoned';
export type RemediationPriority = 'critical' | 'high' | 'medium' | 'low';
export type CompletionMethod = 'auto_resolved' | 'manual' | 'version_upgrade';
export type TriageSessionStatus = 'PREPARING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type TriageStatus = 'accepted_risk' | 'false_positive' | 'needs_remediation' | 'duplicate';
export interface Vulnerability {
    id?: number;
    cve_id: string;
    package_name: string;
    package_version?: string;
    severity: SeverityLevel;
    title?: string;
    description?: string;
    primary_url?: string;
    published_date?: string;
    fixed_version?: string;
    scanner_type: string;
    first_detected: string;
    last_seen: string;
    affected_workloads?: number;
}
export interface Scan {
    id?: number;
    namespace: string;
    scan_label: string;
    status: ScanStatus;
    started_at: string;
    completed_at?: string;
    trivy_version?: string;
    scan_config?: ScanConfig;
    created_at?: string;
    updated_at?: string;
}
export interface ScanConfig {
    severity_threshold?: SeverityLevel;
    scan_types?: string[];
    include_devdependencies?: boolean;
    ignore_unfixed?: boolean;
    offline_scan?: boolean;
    skip_db_update?: boolean;
    skip_java_db_update?: boolean;
}
export interface Workload {
    id?: number;
    scan_id: number;
    namespace: string;
    name: string;
    kind: WorkloadKind;
    image_name?: string;
    image_tag?: string;
    image_created?: string;
    base_image_created?: string;
    created_at: string;
    last_scan_id?: number;
    updated_at?: string;
    instance_status?: string;
}
export interface Comment {
    id?: number;
    vulnerability_id: number;
    author: string;
    comment: string;
    comment_type: CommentType;
    created_at: string;
}
export interface Escalation {
    id?: number;
    vulnerability_id: number;
    escalation_level: number;
    escalated_at: string;
    escalated_by?: string;
    reason?: string;
    ms_teams_message_id?: string;
    status: EscalationStatus;
    vulnerability?: Vulnerability;
}
export interface Remediation {
    id?: number;
    vulnerability_id: number;
    triage_decision_id?: number;
    assigned_to?: string;
    target_date?: string;
    priority?: RemediationPriority;
    status: RemediationStatus;
    completed_at?: string;
    completion_method?: CompletionMethod;
    completed_by?: string;
    notes?: string;
    created_at?: string;
    updated_at?: string;
    comments?: RemediationComment[];
}
export interface RemediationComment {
    id?: number;
    remediation_id: number;
    author: string;
    comment: string;
    created_at: string;
}
export interface TriageSession {
    id?: number;
    session_date: string;
    status: TriageSessionStatus;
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
    completed_at?: string;
    decisions_count?: number;
    decisions?: TriageDecision[];
}
export interface TriageDecision {
    id?: number;
    triage_session_id: number;
    vulnerability_id: number;
    status: TriageStatus;
    notes?: string;
    assigned_to?: string;
    target_date?: string;
    priority?: RemediationPriority;
    created_at: string;
    updated_at?: string;
    vulnerability?: Vulnerability;
    remediation?: Remediation;
}
export interface AffectedWorkload {
    id: number;
    name: string;
    namespace: string;
    kind: string;
    image_name?: string;
    image_tag?: string;
    instance_id: number;
    instance_status: string;
}
export interface TriagePreparation {
    id?: number;
    triage_session_id: number;
    vulnerability_id: number;
    reason: string;
    priority?: RemediationPriority;
    suggested_action?: string;
    created_at: string;
    updated_at?: string;
    vulnerability?: Vulnerability;
    affected_workloads?: AffectedWorkload[];
}
export interface BulkPlan {
    id?: number;
    triage_session_id: number;
    action_type: string;
    criteria: Record<string, any>;
    affected_count: number;
    executed: boolean;
    executed_at?: string;
    created_at: string;
    updated_at?: string;
}
export interface VulnerabilityListQuery {
    severity?: SeverityLevel[];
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
        triaged: number;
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
export interface VulnerabilityWithWorkloads extends Vulnerability {
    workloads?: Workload[];
}
export interface EscalationWithVulnerability extends Escalation {
    vulnerability: Vulnerability;
}
export interface TriageSessionWithDecisions extends TriageSession {
    decisions: TriageDecision[];
}
export interface TriageDecisionWithDetails extends TriageDecision {
    vulnerability: Vulnerability;
    remediation?: Remediation;
}
export interface RemediationWithDetails extends Remediation {
    vulnerability?: Vulnerability;
    triage_decision?: TriageDecision;
    triage_session?: TriageSession;
}
export interface ReportMetadata {
    id?: number;
    report_type: string;
    parameters: Record<string, any>;
    generated_at: string;
    generated_by: string;
    file_path?: string;
}
export interface NotificationSettings {
    id?: number;
    type: 'escalation' | 'report' | 'scan_complete';
    enabled: boolean;
    channel?: string;
    webhook_url?: string;
    recipients?: string[];
    schedule?: string;
    created_at?: string;
    updated_at?: string;
}
export declare function isSeverityLevel(value: any): value is SeverityLevel;
export declare function isWorkloadKind(value: any): value is WorkloadKind;
export declare function isScanStatus(value: any): value is ScanStatus;
export type DateString = string;
export type DateOrString = Date | DateString;
export declare function toISOString(date: DateOrString | undefined): string | undefined;
export declare function fromISOString(date: string | undefined): Date | undefined;
