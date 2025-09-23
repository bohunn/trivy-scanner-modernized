import axios from 'axios';
import { TeamsService } from '../../services/teamsService';
import { Vulnerability, Escalation } from '../../types';

jest.mock('axios');
jest.mock('../../utils/logger', () => ({
  warn: jest.fn(),
  info: jest.fn(),
  error: jest.fn()
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('TeamsService', () => {
  let teamsService: TeamsService;
  let mockVulnerability: Vulnerability;
  let mockEscalation: Escalation;

  beforeEach(() => {
    process.env.TEAMS_WEBHOOK_URL = 'https://teams.webhook.url';
    teamsService = new TeamsService();

    mockVulnerability = {
      id: 1,
      cve_id: 'CVE-2023-0001',
      package_name: 'test-package',
      severity: 'CRITICAL',
      title: 'Test vulnerability',
      scanner_type: 'trivy',
      first_detected: new Date(),
      last_seen: new Date()
    };

    mockEscalation = {
      id: 1,
      vulnerability_id: 1,
      escalation_level: 2,
      escalated_at: new Date(),
      escalated_by: 'test-user',
      reason: 'Critical security issue',
      status: 'pending'
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete process.env.TEAMS_WEBHOOK_URL;
  });

  describe('sendEscalationNotification', () => {
    it('should send escalation notification successfully', async () => {
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: { id: 'message123' }
      });

      const result = await teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      expect(result).toBe('message123');
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://teams.webhook.url',
        expect.objectContaining({
          title: expect.stringContaining('🚨 Security Escalation - Level 2'),
          summary: expect.stringContaining('CVE-2023-0001')
        }),
        expect.objectContaining({
          headers: { 'Content-Type': 'application/json' },
          timeout: 10000
        })
      );
    });

    it('should return null when webhook URL is not configured', async () => {
      delete process.env.TEAMS_WEBHOOK_URL;
      teamsService = new TeamsService();

      const result = await teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      expect(result).toBeNull();
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('should throw error when API call fails', async () => {
      mockedAxios.post.mockRejectedValue(new Error('Network error'));

      await expect(
        teamsService.sendEscalationNotification(mockEscalation, mockVulnerability)
      ).rejects.toThrow('Network error');
    });

    it('should include all escalation details in payload', async () => {
      mockedAxios.post.mockResolvedValue({ status: 200, data: {} });

      await teamsService.sendEscalationNotification(mockEscalation, mockVulnerability);

      const payload = mockedAxios.post.mock.calls[0][1] as any;
      expect(payload.sections[0].facts).toEqual(
        expect.arrayContaining([
          { name: 'Severity', value: 'CRITICAL' },
          { name: 'Package', value: 'test-package' },
          { name: 'Escalation Level', value: '2' },
          { name: 'Escalated By', value: 'test-user' },
          { name: 'Reason', value: 'Critical security issue' }
        ])
      );
    });
  });

  describe('sendVulnerabilityAlert', () => {
    it('should send vulnerability alert successfully', async () => {
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: { id: 'alert456' }
      });

      const result = await teamsService.sendVulnerabilityAlert(mockVulnerability, 3);

      expect(result).toBe('alert456');
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://teams.webhook.url',
        expect.objectContaining({
          title: expect.stringContaining('🔍 New CRITICAL Vulnerability Detected'),
          summary: expect.stringContaining('affects 3 workload(s)')
        }),
        expect.any(Object)
      );
    });

    it('should include vulnerability details in alert payload', async () => {
      mockedAxios.post.mockResolvedValue({ status: 200, data: {} });

      await teamsService.sendVulnerabilityAlert(mockVulnerability, 5);

      const payload = mockedAxios.post.mock.calls[0][1] as any;
      expect(payload.sections[0].facts).toEqual(
        expect.arrayContaining([
          { name: 'Severity', value: 'CRITICAL' },
          { name: 'Package', value: 'test-package' },
          { name: 'Affected Workloads', value: '5' },
          { name: 'Scanner Type', value: 'trivy' }
        ])
      );
    });
  });
});