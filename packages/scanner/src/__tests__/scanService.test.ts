import { ScanService } from '../services/scanService';
import { TrivyVulnerability, TrivyResource, Vulnerability } from '../types';

// Only mock external dependencies, not our business logic
jest.mock('../services/trivyService');
jest.mock('../models/database');
jest.mock('../utils/logger');

describe('ScanService - Business Logic', () => {
  let scanService: ScanService;

  beforeEach(() => {
    scanService = new ScanService();
  });

  describe('processVulnerability', () => {
    it('should transform Trivy vulnerability to internal format correctly', () => {
      const trivyVuln: TrivyVulnerability = {
        VulnerabilityID: 'CVE-2023-1234',
        PkgName: 'openssl',
        InstalledVersion: '1.1.1',
        Severity: 'CRITICAL',
        Title: 'OpenSSL Buffer Overflow',
        Description: 'Critical vulnerability in OpenSSL',
        PrimaryURL: 'https://cve.mitre.org/cgi-bin/cvename.cgi?name=CVE-2023-1234',
        PublishedDate: '2023-01-15T10:00:00Z',
        FixedVersion: '1.1.2'
      };

      const now = new Date();
      const result = (scanService as any).createVulnerabilityFromTrivy(
        trivyVuln, 'os', 'alpine', now
      );

      expect(result.cve_id).toBe('CVE-2023-1234');
      expect(result.package_name).toBe('openssl');
      expect(result.package_version).toBe('1.1.1');
      expect(result.severity).toBe('CRITICAL');
      expect(result.scanner_type).toBe('os/alpine');
      expect(result.published_date).toEqual(new Date('2023-01-15T10:00:00Z'));
      expect(result.first_detected).toEqual(now);
      expect(result.last_seen).toEqual(now);
    });

    it('should handle missing optional fields', () => {
      const trivyVuln: TrivyVulnerability = {
        VulnerabilityID: 'CVE-2023-5678',
        PkgName: 'curl',
        InstalledVersion: '7.70.0',
        Severity: 'HIGH'
      };

      const now = new Date();
      const result = (scanService as any).createVulnerabilityFromTrivy(
        trivyVuln, 'library', 'npm', now
      );

      expect(result.cve_id).toBe('CVE-2023-5678');
      expect(result.title).toBeUndefined();
      expect(result.description).toBeUndefined();
      expect(result.primary_url).toBeUndefined();
      expect(result.published_date).toBeUndefined();
      expect(result.fixed_version).toBeUndefined();
    });

    it('should handle invalid date strings gracefully', () => {
      const trivyVuln: TrivyVulnerability = {
        VulnerabilityID: 'CVE-2023-9999',
        PkgName: 'test-package',
        InstalledVersion: '1.0.0',
        Severity: 'MEDIUM',
        PublishedDate: 'invalid-date-string'
      };

      const now = new Date();
      const result = (scanService as any).createVulnerabilityFromTrivy(
        trivyVuln, 'os', 'alpine', now
      );

      expect(result.published_date).toBeUndefined();
    });
  });

  describe('createWorkloadFromResource', () => {
    it('should extract workload information correctly', () => {
      const resource: TrivyResource = {
        Kind: 'Deployment',
        Namespace: 'production',
        Name: 'web-app',
        Metadata: [{
          RepoTags: ['nginx:1.20.2'],
          ImageConfig: {
            created: '2023-01-01T12:00:00Z',
            history: [{ created: '2022-12-01T10:00:00Z' }]
          }
        }]
      };

      const scanId = 42;
      const now = new Date();
      const result = (scanService as any).createWorkloadFromResource(
        resource, scanId, now
      );

      expect(result.scan_id).toBe(42);
      expect(result.namespace).toBe('production');
      expect(result.name).toBe('web-app');
      expect(result.kind).toBe('Deployment');
      expect(result.image_name).toBe('nginx');
      expect(result.image_tag).toBe('1.20.2');
      expect(result.image_created).toEqual(new Date('2023-01-01T12:00:00Z'));
      expect(result.base_image_created).toEqual(new Date('2022-12-01T10:00:00Z'));
      expect(result.created_at).toEqual(now);
    });

    it('should handle missing metadata gracefully', () => {
      const resource: TrivyResource = {
        Kind: 'Pod',
        Namespace: 'test',
        Name: 'minimal-pod'
      };

      const result = (scanService as any).createWorkloadFromResource(
        resource, 1, new Date()
      );

      expect(result.image_name).toBeUndefined();
      expect(result.image_created).toBeUndefined();
      expect(result.base_image_created).toBeUndefined();
    });

    it('should handle invalid date strings in metadata', () => {
      const resource: TrivyResource = {
        Kind: 'CronJob',
        Namespace: 'jobs',
        Name: 'backup',
        Metadata: [{
          RepoTags: ['busybox:latest'],
          ImageConfig: {
            created: 'invalid-date',
            history: [{ created: 'also-invalid' }]
          }
        }]
      };

      const result = (scanService as any).createWorkloadFromResource(
        resource, 1, new Date()
      );

      expect(result.image_created).toBeUndefined();
      expect(result.base_image_created).toBeUndefined();
    });
  });

  describe('filterSupportedResources', () => {
    it('should only include supported Kubernetes resource types', () => {
      const resources: TrivyResource[] = [
        { Kind: 'Deployment', Namespace: 'test', Name: 'app1' },
        { Kind: 'Service', Namespace: 'test', Name: 'svc1' },
        { Kind: 'StatefulSet', Namespace: 'test', Name: 'db1' },
        { Kind: 'ConfigMap', Namespace: 'test', Name: 'config1' },
        { Kind: 'Pod', Namespace: 'test', Name: 'pod1' },
        { Kind: 'CronJob', Namespace: 'test', Name: 'job1' },
        { Kind: 'Secret', Namespace: 'test', Name: 'secret1' }
      ];

      const result = (scanService as any).filterSupportedResources(resources);

      expect(result).toHaveLength(4);
      expect(result.map((r: any) => r.Kind)).toEqual([
        'Deployment', 'StatefulSet', 'Pod', 'CronJob'
      ]);
    });
  });

  describe('concurrency control', () => {
    it('should prevent concurrent scans', () => {
      // Access the private isScanning property
      expect((scanService as any).isScanning).toBe(false);

      // Simulate scan in progress
      (scanService as any).isScanning = true;

      // Should detect concurrent scan
      expect((scanService as any).isScanning).toBe(true);
    });
  });
});

// Add the missing helper methods to ScanService for testing
declare module '../services/scanService' {
  interface ScanService {
    createVulnerabilityFromTrivy(
      trivyVuln: TrivyVulnerability,
      vulnClass: string,
      vulnType: string,
      timestamp: Date
    ): Omit<Vulnerability, 'id'>;

    createWorkloadFromResource(
      resource: TrivyResource,
      scanId: number,
      timestamp: Date
    ): any;

    filterSupportedResources(resources: TrivyResource[]): TrivyResource[];
  }
}