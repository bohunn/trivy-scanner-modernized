import axios, { AxiosInstance } from 'axios';
import {
  Vulnerability,
  Comment,
  Escalation,
  Scan,
  PaginatedResponse,
  DashboardMetrics,
  VulnerabilityTrend,
  SLAMetrics,
  VulnerabilityFilters,
  TriageSession,
  TriageReport,
  TriagePreparation,
  TriageBulkPlan,
  TriageSessionMetrics
} from '../types';

class ApiService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: '/api/v1',
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      },
      paramsSerializer: {
        indexes: null // This ensures arrays are serialized as severity=CRITICAL&severity=HIGH
      }
    });

    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        console.error('API Error:', error.response?.data || error.message);
        return Promise.reject(error);
      }
    );
  }

  // Health check
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.api.get('/health');
      return response.status === 200;
    } catch {
      return false;
    }
  }

  // Vulnerabilities
  async getVulnerabilities(filters: VulnerabilityFilters = {}): Promise<PaginatedResponse<Vulnerability & { affected_workloads: number }>> {
    const response = await this.api.get('/vulnerabilities', { params: filters });
    return response.data;
  }

  async getVulnerabilityById(id: number): Promise<Vulnerability & { workloads: any[] }> {
    const response = await this.api.get(`/vulnerabilities/${id}`);
    return response.data;
  }

  async updateVulnerabilityStatus(id: number, status: string): Promise<void> {
    await this.api.patch(`/vulnerabilities/${id}/status`, { status });
  }

  async getVulnerabilityComments(id: number): Promise<Comment[]> {
    const response = await this.api.get(`/vulnerabilities/${id}/comments`);
    return response.data;
  }

  async addComment(id: number, comment: Omit<Comment, 'id' | 'vulnerability_id' | 'created_at'>): Promise<void> {
    await this.api.post(`/vulnerabilities/${id}/comments`, comment);
  }

  async deleteComment(vulnerabilityId: number, commentId: number): Promise<void> {
    await this.api.delete(`/vulnerabilities/${vulnerabilityId}/comments/${commentId}`);
  }

  // Escalations
  async getEscalations(): Promise<(Escalation & { vulnerability: Vulnerability })[]> {
    const response = await this.api.get('/escalations');
    return response.data;
  }

  async createEscalation(escalation: {
    vulnerability_id: number;
    escalation_level: number;
    escalated_by?: string;
    reason?: string;
  }): Promise<void> {
    await this.api.post('/escalations', escalation);
  }

  async updateEscalation(id: number, updates: {
    status?: 'pending' | 'acknowledged' | 'resolved';
    ms_teams_message_id?: string;
  }): Promise<void> {
    await this.api.patch(`/escalations/${id}`, updates);
  }

  // Dashboard
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const response = await this.api.get('/dashboard/metrics');
    return response.data;
  }

  async getVulnerabilityTrends(days: number = 30): Promise<VulnerabilityTrend[]> {
    const response = await this.api.get('/dashboard/trends', { params: { days } });
    return response.data;
  }

  async getSLAMetrics(): Promise<SLAMetrics> {
    const response = await this.api.get('/dashboard/sla');
    return response.data;
  }

  async getNamespaces(): Promise<string[]> {
    const response = await this.api.get('/dashboard/namespaces');
    return response.data;
  }

  // Scans
  async getScans(limit: number = 20): Promise<Scan[]> {
    const response = await this.api.get('/scans', { params: { limit } });
    return response.data;
  }

  async getScanById(id: number): Promise<Scan> {
    const response = await this.api.get(`/scans/${id}`);
    return response.data;
  }

  // Teams integration
  async sendTestNotification(message: string = 'Test notification'): Promise<void> {
    await this.api.post('/teams/test', { message });
  }

  async notifyVulnerability(id: number): Promise<void> {
    await this.api.post(`/teams/notify/vulnerability/${id}`);
  }

  // Triage
  async getTriageReport(days: number = 7, namespace?: string): Promise<TriageReport> {
    const params: any = { days };
    if (namespace) params.namespace = namespace;

    const response = await this.api.get('/triage/report', { params });
    return response.data;
  }

  async getTriageSessions(): Promise<TriageSession[]> {
    const response = await this.api.get('/triage/sessions');
    return response.data;
  }

  async getTriageSession(id: number): Promise<TriageSession> {
    const response = await this.api.get(`/triage/sessions/${id}`);
    return response.data;
  }

  async createTriageSession(session: {
    session_date: string;
    status?: string;
    attendees?: string[];
    notes?: string;
    prep_lead?: string;
    prep_notes?: string;
  }): Promise<{ id: number; message: string }> {
    const response = await this.api.post('/triage/sessions', session);
    return response.data;
  }

  async updateTriageSession(id: number, updates: {
    status?: 'PREPARING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
    attendees?: string[];
    notes?: string;
    prep_lead?: string;
    prep_notes?: string;
  }): Promise<void> {
    await this.api.patch(`/triage/sessions/${id}`, updates);
  }

  async createTriageDecision(decision: {
    session_id: number;
    vulnerability_id: number;
    decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
    assigned_to?: string;
    target_date?: string;
    notes?: string;
  }): Promise<{ id: number; message: string }> {
    const response = await this.api.post('/triage/decisions', decision);
    return response.data;
  }

  async completeTriageSession(sessionId: number): Promise<any> {
    const response = await this.api.post(`/triage/sessions/${sessionId}/complete`);
    return response.data;
  }

  async getOverdueResolutions(): Promise<Array<Vulnerability & { marked_resolved_at: string; affected_workloads: number }>> {
    const response = await this.api.get('/triage/overdue');
    return response.data;
  }

  // Enhanced triage system methods
  async getTriagePreparations(sessionId: number): Promise<TriagePreparation[]> {
    const response = await this.api.get(`/triage/sessions/${sessionId}/preparations`);
    return response.data;
  }

  async createTriagePreparation(prep: {
    session_id: number;
    vulnerability_id: number;
    prep_status?: string;
    prep_notes?: string;
    preliminary_decision?: string;
    priority_flag?: string;
    prep_by: string;
  }): Promise<{ id: number; message: string }> {
    const response = await this.api.post('/triage/preparations', prep);
    return response.data;
  }

  async updateTriagePreparation(id: number, updates: {
    prep_status?: string;
    prep_notes?: string;
    preliminary_decision?: string;
    priority_flag?: string;
  }): Promise<void> {
    await this.api.patch(`/triage/preparations/${id}`, updates);
  }

  async getTriageBulkPlans(sessionId: number): Promise<TriageBulkPlan[]> {
    const response = await this.api.get(`/triage/sessions/${sessionId}/bulk-plans`);
    return response.data;
  }

  async createTriageBulkPlan(plan: {
    session_id: number;
    name: string;
    description?: string;
    filters: any;
    estimated_count?: number;
    action: string;
    metadata?: any;
  }): Promise<{ id: number; message: string }> {
    const response = await this.api.post('/triage/bulk-plans', plan);
    return response.data;
  }

  async executeBulkPlan(planId: number, executedBy: string): Promise<{ message: string; affected_vulnerabilities: number }> {
    const response = await this.api.post(`/triage/bulk-plans/${planId}/execute`, { executed_by: executedBy });
    return response.data;
  }

  async updateTriageSessionStatus(sessionId: number, status: string, user?: string): Promise<void> {
    await this.api.patch(`/triage/sessions/${sessionId}/status`, { status, user });
  }

  async getTriageSessionById(sessionId: number): Promise<TriageSession> {
    const response = await this.api.get(`/triage/sessions/${sessionId}`);
    return response.data;
  }

  async getTriageSessionMetrics(sessionId: number): Promise<TriageSessionMetrics | null> {
    const response = await this.api.get(`/triage/sessions/${sessionId}/metrics`);
    return response.data;
  }

  async deleteTriageSession(sessionId: number): Promise<void> {
    await this.api.delete(`/triage/sessions/${sessionId}`);
  }

  async deleteTriagePreparation(prepId: number): Promise<void> {
    await this.api.delete(`/triage/preparations/${prepId}`);
  }

  // Reports
  async getExecutiveSummaryReport(params: {
    start_date?: string;
    end_date?: string;
    namespace?: string;
  } = {}): Promise<any> {
    const response = await this.api.get('/reports/executive-summary', { params });
    return response.data;
  }

  async getVulnerabilityReport(params: {
    start_date?: string;
    end_date?: string;
    namespace?: string;
    namespaces?: string[];
    severity?: string[];
    format?: 'json' | 'csv';
  } = {}): Promise<any> {
    // Convert namespaces array to comma-separated string for backend
    const processedParams = { ...params };
    if (processedParams.namespaces && Array.isArray(processedParams.namespaces)) {
      processedParams.namespaces = processedParams.namespaces.join(',') as any;
    }

    const response = await this.api.get('/reports/vulnerabilities', { params: processedParams });
    return response.data;
  }

  async downloadVulnerabilityReport(params: {
    start_date?: string;
    end_date?: string;
    namespace?: string;
    namespaces?: string[];
    severity?: string[];
  } = {}): Promise<string> {
    // Convert namespaces array to comma-separated string for backend
    const processedParams = { ...params };
    if (processedParams.namespaces && Array.isArray(processedParams.namespaces)) {
      processedParams.namespaces = processedParams.namespaces.join(',') as any;
    }

    const response = await this.api.get('/reports/vulnerabilities', {
      params: { ...processedParams, format: 'csv' },
      responseType: 'text'
    });
    return response.data;
  }

  async getVulnerabilityTrendsReport(params: {
    days?: number;
    granularity?: 'daily' | 'weekly' | 'monthly';
    namespace?: string;
  } = {}): Promise<any> {
    const response = await this.api.get('/reports/trends', { params });
    return response.data;
  }

  async getComplianceReport(params: {
    framework?: 'cis' | 'nist' | 'pci-dss' | 'gdpr';
    namespace?: string;
  } = {}): Promise<any> {
    const response = await this.api.get('/reports/compliance', { params });
    return response.data;
  }

  async getRiskAssessmentReport(params: {
    start_date?: string;
    end_date?: string;
    namespace?: string;
  } = {}): Promise<any> {
    const response = await this.api.get('/reports/risk-assessment', { params });
    return response.data;
  }

  async getSLAPerformanceReport(params: {
    start_date?: string;
    end_date?: string;
    namespace?: string;
  } = {}): Promise<any> {
    const response = await this.api.get('/reports/sla-performance', { params });
    return response.data;
  }

  async getNamespaceComparisonReport(): Promise<any> {
    const response = await this.api.get('/reports/namespace-comparison');
    return response.data;
  }
}

export const apiService = new ApiService();
export default apiService;