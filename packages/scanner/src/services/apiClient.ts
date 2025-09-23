import axios, { AxiosInstance } from 'axios';
import { Vulnerability, Scan, Workload, VulnerabilityInstance } from '../types';
import logger from '../utils/logger';

export interface ApiScanResult {
  scanId: number;
  vulnerabilities: number;
  workloads: number;
  criticalVulns: number;
}

export class ApiClient {
  private client: AxiosInstance;
  private isEnabled: boolean;

  constructor() {
    const apiUrl = process.env.API_URL || 'http://localhost:3001';
    this.isEnabled = !!process.env.API_ENABLED && process.env.API_ENABLED !== 'false';

    this.client = axios.create({
      baseURL: `${apiUrl}/api/v1`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'trivy-scanner/1.0.0'
      }
    });

    if (this.isEnabled) {
      logger.info(`API integration enabled - endpoint: ${apiUrl}`);
    } else {
      logger.info('API integration disabled');
    }
  }

  async sendScanData(
    scan: Omit<Scan, 'id'>,
    workloads: (Omit<Workload, 'id'> & { vulnerabilities: Omit<Vulnerability, 'id'>[] })[],
    vulnerabilityInstances: Omit<VulnerabilityInstance, 'id'>[]
  ): Promise<ApiScanResult | null> {
    if (!this.isEnabled) {
      logger.debug('API integration disabled, skipping data send');
      return null;
    }

    try {
      logger.info('Sending scan data to API service...');

      const payload = {
        scan,
        workloads,
        vulnerability_instances: vulnerabilityInstances
      };

      const response = await this.client.post('/scans/ingest', payload);

      logger.info('Successfully sent scan data to API service', {
        scanId: response.data.scanId,
        vulnerabilities: response.data.vulnerabilities,
        workloads: response.data.workloads
      });

      return response.data;

    } catch (error) {
      if (axios.isAxiosError(error)) {
        logger.error('Failed to send scan data to API service:', {
          status: error.response?.status,
          statusText: error.response?.statusText,
          data: error.response?.data,
          message: error.message
        });
      } else {
        logger.error('Unexpected error sending scan data to API service:', error);
      }

      throw error;
    }
  }

  async notifyHighSeverityVulnerabilities(
    vulnerabilities: (Vulnerability & { workload_count: number })[]
  ): Promise<void> {
    if (!this.isEnabled || vulnerabilities.length === 0) {
      return;
    }

    const criticalAndHigh = vulnerabilities.filter(v =>
      v.severity === 'CRITICAL' || v.severity === 'HIGH'
    );

    if (criticalAndHigh.length === 0) {
      return;
    }

    try {
      logger.info(`Sending high-severity vulnerability notifications for ${criticalAndHigh.length} vulnerabilities`);

      for (const vuln of criticalAndHigh) {
        try {
          await this.client.post(`/teams/notify/vulnerability/${vuln.id}`, {
            affected_workloads: vuln.workload_count
          });

          logger.debug(`Sent Teams notification for vulnerability ${vuln.cve_id}`);
        } catch (error) {
          logger.warn(`Failed to send Teams notification for vulnerability ${vuln.cve_id}:`, error);
        }
      }

    } catch (error) {
      logger.error('Error sending high-severity vulnerability notifications:', error);
    }
  }

  async healthCheck(): Promise<boolean> {
    if (!this.isEnabled) {
      return false;
    }

    try {
      const response = await this.client.get('/health');
      return response.status === 200;
    } catch {
      return false;
    }
  }
}