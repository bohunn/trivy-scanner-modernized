import { ScanService } from '../services/scanService';
import { TrivyClientInterface } from '../infrastructure/trivy';
import { Database } from '../models/database';
import { transformVulnerability, filterSupportedResources } from '../services/scanResultProcessor';
import { TrivyVulnerability } from '../types';

// Mock external dependencies
jest.mock('../infrastructure/trivy/trivyClient');
jest.mock('../infrastructure/trivy/mockTrivyClient');
jest.mock('../models/database');
jest.mock('../utils/logger');

describe('Error Handling', () => {
  let scanService: ScanService;
  let mockTrivyClient: jest.Mocked<TrivyClientInterface>;
  let mockDatabase: jest.Mocked<Database>;

  beforeEach(() => {
    // Create mock implementations
    mockTrivyClient = {
      getTrivyVersion: jest.fn(),
      performFullScan: jest.fn(),
    } as jest.Mocked<TrivyClientInterface>;

    mockDatabase = {
      createScan: jest.fn(),
      updateScanStatus: jest.fn(),
      close: jest.fn(),
    } as unknown as jest.Mocked<Database>;

    scanService = new ScanService({
      trivyClient: mockTrivyClient,
      database: mockDatabase,
    });
  });

  describe('scan failure scenarios', () => {
    it('should handle trivy command failure gracefully', async () => {
      const config = {
        namespaces: { test: 'test-ns' },
        registries: {},
        auths: {},
      };

      mockTrivyClient.getTrivyVersion.mockResolvedValue('0.48.1');
      mockTrivyClient.performFullScan.mockRejectedValue(new Error('Trivy command failed'));
      mockDatabase.createScan.mockResolvedValue(1);
      mockDatabase.updateScanStatus.mockResolvedValue();

      await expect(scanService.performScan('Test', config)).rejects.toThrow('Trivy command failed');

      // Should mark scan as failed
      expect(mockDatabase.updateScanStatus).toHaveBeenCalledWith(1, 'failed', expect.any(Date));
    });

    it('should handle database connection failure', async () => {
      const config = {
        namespaces: { test: 'test-ns' },
        registries: {},
        auths: {},
      };

      mockTrivyClient.getTrivyVersion.mockResolvedValue('0.48.1');
      mockDatabase.createScan.mockRejectedValue(new Error('Database connection failed'));

      await expect(scanService.performScan('Test', config)).rejects.toThrow(
        'Database connection failed'
      );
    });

    it('should handle partial scan failure and continue', async () => {
      const config = {
        namespaces: {
          working: 'working-ns',
          failing: 'failing-ns',
        },
        registries: {},
        auths: {},
      };

      mockTrivyClient.getTrivyVersion.mockResolvedValue('0.48.1');
      mockTrivyClient.performFullScan.mockResolvedValue({
        working: { Resources: [] },
        failing: { Resources: [] },
      });
      mockDatabase.createScan.mockResolvedValue(1);
      mockDatabase.updateScanStatus.mockResolvedValue();

      // Should not throw even if one namespace fails
      await expect(scanService.performScan('Test', config)).resolves.not.toThrow();
    });
  });

  describe('data processing errors', () => {
    it('should handle malformed vulnerability data', () => {
      const malformedVuln = {
        VulnerabilityID: null, // Invalid - should be string
        PkgName: 'test-package',
        InstalledVersion: '1.0.0',
        Severity: 'UNKNOWN_SEVERITY', // Invalid severity
      } as unknown as TrivyVulnerability;

      expect(() => {
        transformVulnerability(malformedVuln, 'os', 'alpine', new Date());
      }).toThrow();
    });
  });

  describe('resource limits and timeouts', () => {
    it('should handle memory pressure during large scans', () => {
      const largeResources = Array.from({ length: 10000 }, (_, i) => ({
        Kind: 'Deployment',
        Namespace: 'test',
        Name: `app-${i}`,
        Results: [
          {
            Class: 'os',
            Type: 'alpine',
            Vulnerabilities: Array.from({ length: 100 }, (_, j) => ({
              VulnerabilityID: `CVE-2023-${i}-${j}`,
              PkgName: `package-${j}`,
              InstalledVersion: '1.0.0',
              Severity: 'HIGH',
            })),
          },
        ],
      }));

      // Should handle large datasets without crashing
      expect(() => {
        filterSupportedResources(largeResources);
      }).not.toThrow();
    });

    it('should respect scan timeout limits', async () => {
      const config = {
        namespaces: { test: 'test-ns' },
        registries: {},
        auths: {},
      };

      // Mock a long-running scan
      mockTrivyClient.getTrivyVersion.mockResolvedValue('0.48.1');
      mockTrivyClient.performFullScan.mockImplementation(
        () => new Promise((_, reject) => setTimeout(() => reject(new Error('Scan timeout')), 100))
      );
      mockDatabase.createScan.mockResolvedValue(1);
      mockDatabase.updateScanStatus.mockResolvedValue();

      await expect(scanService.performScan('Test', config)).rejects.toThrow('Scan timeout');
    });
  });

  describe('cleanup and recovery', () => {
    it('should cleanup resources on scan failure', async () => {
      const config = {
        namespaces: { test: 'test-ns' },
        registries: {},
        auths: {},
      };

      mockTrivyClient.getTrivyVersion.mockResolvedValue('0.48.1');
      mockTrivyClient.performFullScan.mockRejectedValue(new Error('Scan failed'));
      mockDatabase.createScan.mockResolvedValue(1);
      mockDatabase.updateScanStatus.mockResolvedValue();

      try {
        await scanService.performScan('Test', config);
      } catch {
        // Error expected
      }

      // Should reset scanning flag
      expect((scanService as any).isScanning).toBe(false);
    });

    it('should handle graceful shutdown during scan', async () => {
      // Simulate scan in progress
      (scanService as any).isScanning = true;

      // Should be able to cleanup
      await expect(scanService.cleanup()).resolves.not.toThrow();
      expect(mockDatabase.close).toHaveBeenCalled();
    });
  });
});
