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
  VulnerabilityFilters
} from '../types';

class ApiService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: '/api/v1',
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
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
}

export const apiService = new ApiService();
export default apiService;