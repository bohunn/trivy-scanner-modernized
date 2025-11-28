import { TrivyResult } from '../types';

/**
 * Mock scan results for local development without Kubernetes access.
 * Enable with MOCK_SCAN_MODE=true environment variable.
 */
export const mockScanResults: { [namespace: string]: TrivyResult } = {
  development: {
    Resources: [
      {
        Kind: 'Deployment',
        Namespace: 'development',
        Name: 'api-service',
        Metadata: [
          {
            RepoTags: ['node:18.19.0-alpine'],
            ImageConfig: {
              created: '2024-01-15T10:30:00Z',
              history: [{ created: '2024-01-10T08:00:00Z' }],
            },
          },
        ],
        Results: [
          {
            Target: 'node:18.19.0-alpine (alpine 3.18.4)',
            Class: 'os-pkgs',
            Type: 'alpine',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2024-0001',
                PkgName: 'openssl',
                InstalledVersion: '3.1.4-r0',
                FixedVersion: '3.1.4-r1',
                Severity: 'CRITICAL',
                Title: 'OpenSSL: Buffer overflow in X.509 certificate verification',
                Description:
                  'A buffer overflow vulnerability exists in the X.509 certificate verification process that could allow remote code execution.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2024-0001',
                PublishedDate: '2024-01-10T12:00:00Z',
              },
              {
                VulnerabilityID: 'CVE-2024-0002',
                PkgName: 'libcrypto3',
                InstalledVersion: '3.1.4-r0',
                FixedVersion: '3.1.4-r1',
                Severity: 'HIGH',
                Title: 'LibCrypto: Memory corruption in RSA key handling',
                Description:
                  'Memory corruption vulnerability in RSA key handling could lead to denial of service.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2024-0002',
                PublishedDate: '2024-01-08T09:00:00Z',
              },
            ],
          },
          {
            Target: 'package-lock.json',
            Class: 'lang-pkgs',
            Type: 'npm',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2023-45678',
                PkgName: 'express',
                InstalledVersion: '4.18.2',
                FixedVersion: '4.19.0',
                Severity: 'HIGH',
                Title: 'Express.js: Path traversal vulnerability',
                Description:
                  'A path traversal vulnerability in Express.js static file serving middleware.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2023-45678',
                PublishedDate: '2023-11-15T14:00:00Z',
              },
            ],
          },
        ],
      },
      {
        Kind: 'Deployment',
        Namespace: 'development',
        Name: 'web-dashboard',
        Metadata: [
          {
            RepoTags: ['nginx:1.25.3-alpine'],
            ImageConfig: {
              created: '2024-01-12T14:00:00Z',
              history: [{ created: '2024-01-05T10:00:00Z' }],
            },
          },
        ],
        Results: [
          {
            Target: 'nginx:1.25.3-alpine (alpine 3.18.4)',
            Class: 'os-pkgs',
            Type: 'alpine',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2024-0003',
                PkgName: 'curl',
                InstalledVersion: '8.4.0-r0',
                FixedVersion: '8.5.0-r0',
                Severity: 'MEDIUM',
                Title: 'curl: Cookie injection vulnerability',
                Description: 'A cookie injection vulnerability in curl could allow session hijacking.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2024-0003',
                PublishedDate: '2024-01-05T16:00:00Z',
              },
            ],
          },
        ],
      },
      {
        Kind: 'StatefulSet',
        Namespace: 'development',
        Name: 'postgres-db',
        Metadata: [
          {
            RepoTags: ['postgres:15.4-alpine'],
            ImageConfig: {
              created: '2023-12-20T08:00:00Z',
              history: [{ created: '2023-12-15T06:00:00Z' }],
            },
          },
        ],
        Results: [
          {
            Target: 'postgres:15.4-alpine (alpine 3.18.4)',
            Class: 'os-pkgs',
            Type: 'alpine',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2023-99999',
                PkgName: 'zlib',
                InstalledVersion: '1.2.13-r1',
                FixedVersion: '1.3.0-r0',
                Severity: 'HIGH',
                Title: 'zlib: Heap buffer overflow in inflate',
                Description:
                  'A heap buffer overflow in zlib inflate function could lead to remote code execution.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2023-99999',
                PublishedDate: '2023-10-20T11:00:00Z',
              },
            ],
          },
        ],
      },
    ],
  },
  staging: {
    Resources: [
      {
        Kind: 'Deployment',
        Namespace: 'staging',
        Name: 'api-service',
        Metadata: [
          {
            RepoTags: ['node:20.10.0-alpine'],
            ImageConfig: {
              created: '2024-01-18T09:00:00Z',
              history: [{ created: '2024-01-15T07:00:00Z' }],
            },
          },
        ],
        Results: [
          {
            Target: 'node:20.10.0-alpine (alpine 3.19.0)',
            Class: 'os-pkgs',
            Type: 'alpine',
            Vulnerabilities: [
              {
                VulnerabilityID: 'CVE-2024-0004',
                PkgName: 'busybox',
                InstalledVersion: '1.36.1-r4',
                FixedVersion: '1.36.1-r5',
                Severity: 'MEDIUM',
                Title: 'BusyBox: Command injection in awk',
                Description: 'A command injection vulnerability in BusyBox awk implementation.',
                PrimaryURL: 'https://nvd.nist.gov/vuln/detail/CVE-2024-0004',
                PublishedDate: '2024-01-12T10:00:00Z',
              },
            ],
          },
        ],
      },
      {
        Kind: 'CronJob',
        Namespace: 'staging',
        Name: 'backup-job',
        Metadata: [
          {
            RepoTags: ['alpine:3.19.0'],
            ImageConfig: {
              created: '2024-01-10T12:00:00Z',
              history: [{ created: '2024-01-08T10:00:00Z' }],
            },
          },
        ],
        Results: [
          {
            Target: 'alpine:3.19.0 (alpine 3.19.0)',
            Class: 'os-pkgs',
            Type: 'alpine',
            Vulnerabilities: [],
          },
        ],
      },
    ],
  },
};

/**
 * Mock Trivy version for development
 */
export const mockTrivyVersion = '0.56.1';
