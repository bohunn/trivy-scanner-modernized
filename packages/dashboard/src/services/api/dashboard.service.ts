import { apiClient } from './client';
import {
  DashboardMetrics,
  VulnerabilityTrend,
  SLAMetrics
} from '@trivy-scanner/types';

/**
 * Service for dashboard-related API operations
 */
export const dashboardService = {
  /**
   * Get dashboard metrics
   */
  async getMetrics(): Promise<DashboardMetrics> {
    return apiClient.get('/dashboard/metrics');
  },

  /**
   * Get vulnerability trends
   */
  async getTrends(days: number = 30): Promise<VulnerabilityTrend[]> {
    return apiClient.get('/dashboard/trends', { days });
  },

  /**
   * Get SLA metrics
   */
  async getSLAMetrics(): Promise<SLAMetrics> {
    return apiClient.get('/dashboard/sla');
  },

  /**
   * Get available namespaces
   */
  async getNamespaces(): Promise<string[]> {
    return apiClient.get('/dashboard/namespaces');
  }
};