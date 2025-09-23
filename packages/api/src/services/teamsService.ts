import axios from 'axios';
import { TeamsNotificationPayload, Vulnerability, Escalation } from '../types';
import logger from '../utils/logger';

export class TeamsService {
  private readonly webhookUrl: string;

  constructor() {
    this.webhookUrl = process.env.TEAMS_WEBHOOK_URL || '';
  }

  private isConfigured(): boolean {
    return !!this.webhookUrl;
  }

  async sendEscalationNotification(
    escalation: Escalation,
    vulnerability: Vulnerability
  ): Promise<string | null> {
    if (!this.isConfigured()) {
      logger.warn('Teams webhook URL not configured, skipping notification');
      return null;
    }

    const payload: TeamsNotificationPayload = {
      title: `🚨 Security Escalation - Level ${escalation.escalation_level}`,
      summary: `Critical vulnerability ${vulnerability.cve_id} has been escalated`,
      sections: [
        {
          activityTitle: `Vulnerability: ${vulnerability.cve_id}`,
          activitySubtitle: vulnerability.title || 'No title available',
          facts: [
            {
              name: 'Severity',
              value: vulnerability.severity
            },
            {
              name: 'Package',
              value: vulnerability.package_name
            },
            {
              name: 'Escalation Level',
              value: escalation.escalation_level.toString()
            },
            {
              name: 'Escalated By',
              value: escalation.escalated_by || 'System'
            },
            {
              name: 'Reason',
              value: escalation.reason || 'No reason provided'
            }
          ]
        }
      ],
      potentialAction: [
        {
          '@type': 'OpenUri',
          name: 'View Details',
          target: [`${process.env.DASHBOARD_URL || 'http://localhost:3000'}/vulnerabilities/${vulnerability.id}`]
        }
      ]
    };

    try {
      const response = await axios.post(this.webhookUrl, payload, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      logger.info(`Teams notification sent for escalation ${escalation.id}`, {
        escalationId: escalation.id,
        vulnerabilityId: vulnerability.id,
        responseStatus: response.status
      });

      return response.data?.id || 'message_sent';
    } catch (error) {
      logger.error('Failed to send Teams notification:', {
        escalationId: escalation.id,
        vulnerabilityId: vulnerability.id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  async sendVulnerabilityAlert(vulnerability: Vulnerability, affectedWorkloads: number): Promise<string | null> {
    if (!this.isConfigured()) {
      logger.warn('Teams webhook URL not configured, skipping notification');
      return null;
    }

    const payload: TeamsNotificationPayload = {
      title: `🔍 New ${vulnerability.severity} Vulnerability Detected`,
      summary: `${vulnerability.cve_id} affects ${affectedWorkloads} workload(s)`,
      sections: [
        {
          activityTitle: `CVE: ${vulnerability.cve_id}`,
          activitySubtitle: vulnerability.title || 'No title available',
          facts: [
            {
              name: 'Severity',
              value: vulnerability.severity
            },
            {
              name: 'Package',
              value: vulnerability.package_name
            },
            {
              name: 'Affected Workloads',
              value: affectedWorkloads.toString()
            },
            {
              name: 'Scanner Type',
              value: vulnerability.scanner_type
            },
            {
              name: 'First Detected',
              value: new Date(vulnerability.first_detected).toLocaleString()
            }
          ]
        }
      ],
      potentialAction: [
        {
          '@type': 'OpenUri',
          name: 'View Details',
          target: [`${process.env.DASHBOARD_URL || 'http://localhost:3000'}/vulnerabilities/${vulnerability.id}`]
        }
      ]
    };

    try {
      const response = await axios.post(this.webhookUrl, payload, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      logger.info(`Teams vulnerability alert sent`, {
        vulnerabilityId: vulnerability.id,
        cveId: vulnerability.cve_id,
        responseStatus: response.status
      });

      return response.data?.id || 'message_sent';
    } catch (error) {
      logger.error('Failed to send Teams vulnerability alert:', {
        vulnerabilityId: vulnerability.id,
        cveId: vulnerability.cve_id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }
}