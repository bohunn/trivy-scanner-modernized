import { ApiClient } from '../../services/apiClient';

jest.mock('../../utils/logger', () => ({
  info: jest.fn(),
  debug: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('API Integration Logic', () => {
  let apiClient: ApiClient;

  beforeEach(() => {
    process.env.API_ENABLED = 'true';
    process.env.API_URL = 'http://localhost:3001';
    apiClient = new ApiClient();
  });

  afterEach(() => {
    delete process.env.API_ENABLED;
    delete process.env.API_URL;
  });

  describe('configuration handling', () => {
    it('should be enabled when API_ENABLED is true', () => {
      process.env.API_ENABLED = 'true';
      const client = new ApiClient();

      expect(client['isEnabled']).toBe(true);
    });

    it('should be disabled when API_ENABLED is false', () => {
      process.env.API_ENABLED = 'false';
      const client = new ApiClient();

      expect(client['isEnabled']).toBe(false);
    });

    it('should be disabled when API_ENABLED is not set', () => {
      delete process.env.API_ENABLED;
      const client = new ApiClient();

      expect(client['isEnabled']).toBe(false);
    });

    it('should use default API URL when not configured', () => {
      delete process.env.API_URL;
      const client = new ApiClient();

      expect(client['client'].defaults.baseURL).toBe('http://localhost:3001/api/v1');
    });

    it('should use custom API URL when configured', () => {
      process.env.API_URL = 'https://api.example.com';
      const client = new ApiClient();

      expect(client['client'].defaults.baseURL).toBe('https://api.example.com/api/v1');
    });
  });

  describe('payload formatting', () => {
    it('should format scan data payload correctly', async () => {
      const mockScan = {
        namespace: 'production',
        scan_label: 'nightly-scan',
        status: 'completed' as const,
        started_at: new Date('2023-01-15T10:00:00Z'),
        completed_at: new Date('2023-01-15T10:30:00Z'),
        trivy_version: '0.35.0',
      };

      const mockWorkloads = [
        {
          scan_id: 1,
          namespace: 'production',
          name: 'webapp',
          kind: 'Deployment' as const,
          created_at: new Date('2023-01-15T10:05:00Z'),
          vulnerabilities: [
            {
              cve_id: 'CVE-2023-0001',
              package_name: 'openssl',
              severity: 'HIGH' as const,
              scanner_type: 'trivy',
              first_detected: new Date('2023-01-15T10:05:00Z'),
              last_seen: new Date('2023-01-15T10:05:00Z'),
            },
          ],
        },
      ];

      const mockInstances = [
        {
          vulnerability_id: 1,
          workload_id: 1,
          scan_id: 1,
          status: 'open' as const,
          created_at: new Date('2023-01-15T10:05:00Z'),
        },
      ];

      // Mock the axios call to capture the payload
      const mockPost = jest.fn().mockResolvedValue({
        data: { scanId: 123, vulnerabilities: 1, workloads: 1, criticalVulns: 0 },
      });
      apiClient['client'].post = mockPost;

      await apiClient.sendScanData(mockScan, mockWorkloads, mockInstances);

      expect(mockPost).toHaveBeenCalledWith('/scans/ingest', {
        scan: mockScan,
        workloads: mockWorkloads,
        vulnerability_instances: mockInstances,
      });
    });

    it('should handle high-severity vulnerability filtering', async () => {
      const vulnerabilities = [
        {
          id: 1,
          cve_id: 'CVE-2023-0001',
          package_name: 'openssl',
          severity: 'CRITICAL' as const,
          scanner_type: 'trivy',
          first_detected: new Date(),
          last_seen: new Date(),
          workload_count: 3,
        },
        {
          id: 2,
          cve_id: 'CVE-2023-0002',
          package_name: 'nginx',
          severity: 'MEDIUM' as const,
          scanner_type: 'trivy',
          first_detected: new Date(),
          last_seen: new Date(),
          workload_count: 1,
        },
        {
          id: 3,
          cve_id: 'CVE-2023-0003',
          package_name: 'curl',
          severity: 'HIGH' as const,
          scanner_type: 'trivy',
          first_detected: new Date(),
          last_seen: new Date(),
          workload_count: 2,
        },
      ];

      const mockPost = jest.fn().mockResolvedValue({ data: {} });
      apiClient['client'].post = mockPost;

      await apiClient.notifyHighSeverityVulnerabilities(vulnerabilities);

      // Should only notify for CRITICAL and HIGH vulnerabilities (2 calls)
      expect(mockPost).toHaveBeenCalledTimes(2);
      expect(mockPost).toHaveBeenCalledWith('/teams/notify/vulnerability/1', {
        affected_workloads: 3,
      });
      expect(mockPost).toHaveBeenCalledWith('/teams/notify/vulnerability/3', {
        affected_workloads: 2,
      });
    });

    it('should skip notifications when API is disabled', async () => {
      process.env.API_ENABLED = 'false';
      const disabledClient = new ApiClient();

      const result = await disabledClient.sendScanData(
        { namespace: 'test', scan_label: 'test', status: 'completed', started_at: new Date() },
        [],
        []
      );

      expect(result).toBeNull();
    });
  });

  describe('error handling', () => {
    it('should handle API errors gracefully', async () => {
      apiClient['client'].post = jest.fn().mockRejectedValue(new Error('Network error'));

      await expect(
        apiClient.sendScanData(
          { namespace: 'test', scan_label: 'test', status: 'completed', started_at: new Date() },
          [],
          []
        )
      ).rejects.toThrow('Network error');
    });

    it('should continue processing other vulnerabilities if one notification fails', async () => {
      let callCount = 0;
      const mockPost = jest.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new Error('Teams API error'));
        }
        return Promise.resolve({ data: {} });
      });

      apiClient['client'].post = mockPost;

      const vulnerabilities = [
        {
          id: 1,
          cve_id: 'CVE-2023-0001',
          package_name: 'openssl',
          severity: 'CRITICAL' as const,
          scanner_type: 'trivy',
          first_detected: new Date(),
          last_seen: new Date(),
          workload_count: 1,
        },
        {
          id: 2,
          cve_id: 'CVE-2023-0002',
          package_name: 'curl',
          severity: 'HIGH' as const,
          scanner_type: 'trivy',
          first_detected: new Date(),
          last_seen: new Date(),
          workload_count: 1,
        },
      ];

      // Should not throw error, should continue processing
      await expect(
        apiClient.notifyHighSeverityVulnerabilities(vulnerabilities)
      ).resolves.not.toThrow();

      expect(mockPost).toHaveBeenCalledTimes(2);
    });
  });
});
