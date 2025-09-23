import { TeamsService } from '../../services/teamsService';
import { Vulnerability, Escalation } from '../../types';

jest.mock('axios', () => ({
  post: jest.fn()
}));
jest.mock('../../utils/logger', () => ({
  warn: jest.fn(),
  info: jest.fn(),
  error: jest.fn()
}));

describe('Teams Payload Generation Logic', () => {
  let teamsService: TeamsService;
  let mockVulnerability: Vulnerability;
  let mockEscalation: Escalation;

  beforeEach(() => {
    process.env.TEAMS_WEBHOOK_URL = 'https://test.webhook.url';
    process.env.DASHBOARD_URL = 'https://dashboard.test';
    teamsService = new TeamsService();

    mockVulnerability = {
      id: 123,
      cve_id: 'CVE-2023-9999',
      package_name: 'critical-package',
      severity: 'CRITICAL',
      title: 'Remote Code Execution Vulnerability',
      scanner_type: 'trivy',
      first_detected: new Date('2023-01-15'),
      last_seen: new Date('2023-01-20')
    };

    mockEscalation = {
      id: 456,
      vulnerability_id: 123,
      escalation_level: 3,
      escalated_at: new Date('2023-01-16'),
      escalated_by: 'security-team',
      reason: 'Critical vulnerability in production workload',
      status: 'pending'
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete process.env.TEAMS_WEBHOOK_URL;
    delete process.env.DASHBOARD_URL;
  });

  describe('escalation notification payload structure', () => {
    it('should generate correct escalation payload with all fields', () => {
      const axiosMock = require('axios');
      axiosMock.post.mockResolvedValue({ status: 200, data: {} });

      teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      expect(axiosMock.post).toHaveBeenCalledWith(
        'https://test.webhook.url',
        expect.objectContaining({
          title: '🚨 Security Escalation - Level 3',
          summary: 'Critical vulnerability CVE-2023-9999 has been escalated',
          sections: expect.arrayContaining([
            expect.objectContaining({
              activityTitle: 'Vulnerability: CVE-2023-9999',
              activitySubtitle: 'Remote Code Execution Vulnerability',
              facts: expect.arrayContaining([
                { name: 'Severity', value: 'CRITICAL' },
                { name: 'Package', value: 'critical-package' },
                { name: 'Escalation Level', value: '3' },
                { name: 'Escalated By', value: 'security-team' },
                { name: 'Reason', value: 'Critical vulnerability in production workload' }
              ])
            })
          ]),
          potentialAction: expect.arrayContaining([
            expect.objectContaining({
              '@type': 'OpenUri',
              name: 'View Details',
              target: ['https://dashboard.test/vulnerabilities/123']
            })
          ])
        }),
        expect.any(Object)
      );
    });

    it('should handle missing optional fields gracefully', () => {
      const minimalEscalation: Escalation = {
        id: 1,
        vulnerability_id: 1,
        escalation_level: 1,
        escalated_at: new Date(),
        status: 'pending'
      };

      const minimalVulnerability: Vulnerability = {
        id: 1,
        cve_id: 'CVE-2023-0001',
        package_name: 'test-package',
        severity: 'HIGH',
        scanner_type: 'trivy',
        first_detected: new Date(),
        last_seen: new Date()
      };

      const axiosMock = require('axios');
      axiosMock.post.mockResolvedValue({ status: 200, data: {} });

      teamsService.sendEscalationNotification(minimalEscalation, minimalVulnerability);

      const payload = axiosMock.post.mock.calls[0][1];
      const facts = payload.sections[0].facts;

      expect(facts).toContainEqual({ name: 'Escalated By', value: 'System' });
      expect(facts).toContainEqual({ name: 'Reason', value: 'No reason provided' });
      expect(payload.sections[0].activitySubtitle).toBe('No title available');
    });
  });

  describe('vulnerability alert payload structure', () => {
    it('should generate correct vulnerability alert payload', () => {
      const axiosMock = require('axios');
      axiosMock.post.mockResolvedValue({ status: 200, data: {} });

      teamsService.sendVulnerabilityAlert(mockVulnerability, 5);

      expect(axiosMock.post).toHaveBeenCalledWith(
        'https://test.webhook.url',
        expect.objectContaining({
          title: '🔍 New CRITICAL Vulnerability Detected',
          summary: 'CVE-2023-9999 affects 5 workload(s)',
          sections: expect.arrayContaining([
            expect.objectContaining({
              activityTitle: 'CVE: CVE-2023-9999',
              activitySubtitle: 'Remote Code Execution Vulnerability',
              facts: expect.arrayContaining([
                { name: 'Severity', value: 'CRITICAL' },
                { name: 'Package', value: 'critical-package' },
                { name: 'Affected Workloads', value: '5' },
                { name: 'Scanner Type', value: 'trivy' }
              ])
            })
          ])
        }),
        expect.any(Object)
      );
    });

    it('should include first detected timestamp in facts', () => {
      const axiosMock = require('axios');
      axiosMock.post.mockResolvedValue({ status: 200, data: {} });

      teamsService.sendVulnerabilityAlert(mockVulnerability, 1);

      const payload = axiosMock.post.mock.calls[0][1];
      const facts = payload.sections[0].facts;
      const firstDetectedFact = facts.find((f: any) => f.name === 'First Detected');

      expect(firstDetectedFact).toBeDefined();
      expect(firstDetectedFact.value).toContain('2023');
    });
  });

  describe('configuration handling', () => {
    it('should return null when webhook URL not configured', async () => {
      delete process.env.TEAMS_WEBHOOK_URL;
      teamsService = new TeamsService();

      const result = await teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      expect(result).toBeNull();
    });

    it('should use default dashboard URL when not configured', () => {
      delete process.env.DASHBOARD_URL;
      teamsService = new TeamsService();

      const axiosMock = require('axios');
      axiosMock.post.mockResolvedValue({ status: 200, data: {} });

      teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      const payload = axiosMock.post.mock.calls[0][1];
      expect(payload.potentialAction[0].target[0]).toBe('http://localhost:3000/vulnerabilities/123');
    });
  });
});