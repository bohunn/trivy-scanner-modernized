import { ScanIngestionService } from '../../services/ScanIngestionService';
import { Pool } from 'pg';

describe('ScanIngestionService', () => {
  let service: ScanIngestionService;
  let mockPool: jest.Mocked<Pool>;
  let mockClient: {
    query: jest.Mock;
    release: jest.Mock;
  };

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };

    mockPool = {
      connect: jest.fn().mockResolvedValue(mockClient)
    } as any;

    service = new ScanIngestionService(mockPool);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('ingestScan', () => {
    it('should successfully ingest a scan with workloads', async () => {
      const scanData = {
        namespace: 'production',
        scan_label: 'daily-scan',
        status: 'completed' as const,
        started_at: new Date('2023-01-01T00:00:00Z'),
        completed_at: new Date('2023-01-01T01:00:00Z')
      };

      const workloads = [{
        namespace: 'production',
        name: 'web-app',
        kind: 'Deployment' as const,
        image_name: 'myapp',
        image_tag: 'v1.0.0',
        created_at: new Date('2023-01-01T00:00:00Z'),
        vulnerabilities: [{
          cve_id: 'CVE-2023-0001',
          package_name: 'openssl',
          severity: 'CRITICAL' as const,
          scanner_type: 'trivy',
          first_detected: new Date('2023-01-01T00:00:00Z'),
          last_seen: new Date('2023-01-01T01:00:00Z')
        }]
      }];

      // Mock BEGIN transaction
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      // Mock scan creation
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 1 }]
      });

      // Mock vulnerability upsert
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 101 }]
      });

      // Mock workload upsert
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 201 }]
      });

      // Mock vulnerability instance creation
      mockClient.query.mockResolvedValueOnce({
        rows: []
      });

      // Mock COMMIT transaction
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await service.ingestScan(scanData, workloads);

      expect(result.scanId).toBe(1);
      expect(result.workloads).toBe(1);
      expect(result.vulnerabilities).toBe(1);
      expect(result.criticalVulns).toBe(1);
      expect(mockClient.query).toHaveBeenCalledTimes(6);
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should rollback transaction on error', async () => {
      const scanData = {
        namespace: 'production',
        scan_label: 'daily-scan',
        status: 'completed' as const,
        started_at: new Date('2023-01-01T00:00:00Z')
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockRejectedValueOnce(new Error('Database error'));

      await expect(service.ingestScan(scanData, [])).rejects.toThrow('Database error');
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should handle empty workloads array', async () => {
      const scanData = {
        namespace: 'production',
        scan_label: 'empty-scan',
        status: 'completed' as const,
        started_at: new Date('2023-01-01T00:00:00Z')
      };

      // Mock BEGIN transaction
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      // Mock scan creation
      mockClient.query.mockResolvedValueOnce({
        rows: [{ id: 1 }]
      });

      // Mock COMMIT transaction
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await service.ingestScan(scanData, []);

      expect(result.scanId).toBe(1);
      expect(result.workloads).toBe(0);
      expect(result.vulnerabilities).toBe(0);
      expect(result.criticalVulns).toBe(0);
    });

    it('should track critical vulnerability count correctly', async () => {
      const scanData = {
        namespace: 'production',
        scan_label: 'critical-scan',
        status: 'completed' as const,
        started_at: new Date('2023-01-01T00:00:00Z')
      };

      const workloads = [{
        namespace: 'production',
        name: 'app1',
        kind: 'Deployment' as const,
        created_at: new Date('2023-01-01T00:00:00Z'),
        vulnerabilities: [
          {
            cve_id: 'CVE-2023-0001',
            package_name: 'pkg1',
            severity: 'CRITICAL' as const,
            scanner_type: 'trivy',
            first_detected: new Date('2023-01-01T00:00:00Z'),
            last_seen: new Date('2023-01-01T01:00:00Z')
          },
          {
            cve_id: 'CVE-2023-0002',
            package_name: 'pkg2',
            severity: 'HIGH' as const,
            scanner_type: 'trivy',
            first_detected: new Date('2023-01-01T00:00:00Z'),
            last_seen: new Date('2023-01-01T01:00:00Z')
          },
          {
            cve_id: 'CVE-2023-0003',
            package_name: 'pkg3',
            severity: 'CRITICAL' as const,
            scanner_type: 'trivy',
            first_detected: new Date('2023-01-01T00:00:00Z'),
            last_seen: new Date('2023-01-01T01:00:00Z')
          }
        ]
      }];

      // Mock for transaction operations and scan/vulnerability operations
      let callCount = 0;
      mockClient.query.mockImplementation(() => {
        callCount++;
        if (callCount === 1) return Promise.resolve({ rows: [] }); // BEGIN
        if (callCount === 2) return Promise.resolve({ rows: [{ id: 1 }] }); // scan insert
        if (callCount >= 3 && callCount <= 5) return Promise.resolve({ rows: [{ id: 100 + callCount }] }); // vulnerability upserts
        if (callCount === 6) return Promise.resolve({ rows: [{ id: 201 }] }); // workload upsert
        if (callCount >= 7 && callCount <= 9) return Promise.resolve({ rows: [] }); // vulnerability instances
        return Promise.resolve({ rows: [] }); // COMMIT
      });

      const result = await service.ingestScan(scanData, workloads);

      expect(result.criticalVulns).toBe(2);
      expect(result.vulnerabilities).toBe(3);
    });
  });
});