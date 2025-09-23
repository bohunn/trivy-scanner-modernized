import { ScanConfig } from '../types';

// Test configuration validation without external dependencies
describe('Configuration Validation', () => {

  describe('validateScanConfig', () => {
    it('should accept valid configuration', () => {
      const config: ScanConfig = {
        namespaces: {
          'app1': 'production-app1',
          'app2': 'staging-app2'
        },
        registries: {
          'registry.example.com': 'username'
        },
        auths: {
          'registry.example.com': 'password123'
        }
      };

      expect(() => validateScanConfig(config)).not.toThrow();
    });

    it('should reject config with empty namespaces', () => {
      const config: ScanConfig = {
        namespaces: {},
        registries: {},
        auths: {}
      };

      expect(() => validateScanConfig(config)).toThrow('No namespaces configured for scanning');
    });

    it('should reject config with invalid namespace values', () => {
      const config: ScanConfig = {
        namespaces: {
          'app1': '',
          'app2': 'valid-namespace'
        },
        registries: {},
        auths: {}
      };

      expect(() => validateScanConfig(config)).toThrow('Invalid namespace configuration for app1');
    });

    it('should handle missing registries and auths gracefully', () => {
      const config: ScanConfig = {
        namespaces: {
          'app1': 'production'
        },
        registries: {},
        auths: {}
      };

      expect(() => validateScanConfig(config)).not.toThrow();
    });

    it('should warn about registry without authentication', () => {
      const config: ScanConfig = {
        namespaces: {
          'app1': 'production'
        },
        registries: {
          'registry.example.com': 'username'
        },
        auths: {}
      };

      const warnings = validateScanConfig(config);
      expect(warnings).toContain('No password found for registry registry.example.com');
    });

    it('should validate namespace naming conventions', () => {
      const config: ScanConfig = {
        namespaces: {
          'valid-app': 'production',
          'invalid app with spaces': 'staging',
          'UPPERCASE': 'test'
        },
        registries: {},
        auths: {}
      };

      const warnings = validateScanConfig(config);
      expect(warnings).toContain('Namespace key "invalid app with spaces" contains invalid characters');
    });
  });

  describe('parseScanSchedule', () => {
    it('should accept valid cron expressions', () => {
      const validSchedules = [
        '0 0 * * * *',     // Every hour
        '0 0 0 * * *',     // Daily at midnight
        '0 0 0 * * 1',     // Weekly on Monday
        '0 30 2 * * *'     // Daily at 2:30 AM
      ];

      validSchedules.forEach(schedule => {
        expect(() => parseScanSchedule(schedule)).not.toThrow();
      });
    });

    it('should reject invalid cron expressions', () => {
      const invalidSchedules = [
        'invalid',
        '* * * * *',       // Missing seconds
        '60 0 0 * * *',    // Invalid seconds (60)
        '0 60 0 * * *',    // Invalid minutes (60)
        '0 0 25 * * *'     // Invalid hours (25)
      ];

      invalidSchedules.forEach(schedule => {
        expect(() => parseScanSchedule(schedule)).toThrow(`Invalid cron pattern: ${schedule}`);
      });
    });
  });

  describe('environment variable validation', () => {
    const originalEnv = process.env;

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should use default values when environment variables are missing', () => {
      process.env = {};

      const config = getEnvironmentConfig();

      expect(config.trivyBinary).toBe('trivy');
      expect(config.scanDir).toBe('/tmp/trivy/scans');
      expect(config.cacheDir).toBe('/tmp/trivy/cache');
      expect(config.schedule).toBe('0 0 * * * *');
    });

    it('should use environment variables when provided', () => {
      process.env = {
        TRIVY: '/usr/local/bin/trivy',
        SCANDIR: '/custom/scans',
        CACHEDIR: '/custom/cache',
        SCHEDULE: '0 0 0 * * *'
      };

      const config = getEnvironmentConfig();

      expect(config.trivyBinary).toBe('/usr/local/bin/trivy');
      expect(config.scanDir).toBe('/custom/scans');
      expect(config.cacheDir).toBe('/custom/cache');
      expect(config.schedule).toBe('0 0 0 * * *');
    });

    it('should validate directory paths', () => {
      process.env = {
        SCANDIR: '/invalid\0path',
        CACHEDIR: ''
      };

      expect(() => getEnvironmentConfig()).toThrow('Invalid directory path');
    });
  });
});

// Helper functions that should be implemented in the actual service
function validateScanConfig(config: ScanConfig): string[] {
  const warnings: string[] = [];

  if (!config.namespaces || Object.keys(config.namespaces).length === 0) {
    throw new Error('No namespaces configured for scanning');
  }

  for (const [key, value] of Object.entries(config.namespaces)) {
    if (!value || typeof value !== 'string' || value.trim() === '') {
      throw new Error(`Invalid namespace configuration for ${key}: ${value}`);
    }

    // Check for invalid characters in namespace keys
    if (!/^[a-z0-9-]+$/.test(key)) {
      warnings.push(`Namespace key "${key}" contains invalid characters`);
    }
  }

  // Check for registries without authentication
  for (const registry of Object.keys(config.registries || {})) {
    if (!config.auths?.[registry]) {
      warnings.push(`No password found for registry ${registry}`);
    }
  }

  return warnings;
}

function parseScanSchedule(schedule: string): void {
  // Basic cron validation (should use node-cron.validate in real implementation)
  const parts = schedule.split(' ');
  if (parts.length !== 6) {
    throw new Error(`Invalid cron pattern: ${schedule}`);
  }

  // Validate individual parts
  const [seconds, minutes, hours] = parts;

  if (parseInt(seconds) >= 60 || parseInt(minutes) >= 60 || parseInt(hours) >= 24) {
    throw new Error(`Invalid cron pattern: ${schedule}`);
  }
}

function getEnvironmentConfig() {
  const scanDir = process.env.SCANDIR || '/tmp/trivy/scans';
  const cacheDir = process.env.CACHEDIR || '/tmp/trivy/cache';

  // Validate directory paths
  if (scanDir.includes('\0') || cacheDir.includes('\0') || scanDir === '' || cacheDir === '') {
    throw new Error('Invalid directory path');
  }

  return {
    trivyBinary: process.env.TRIVY || 'trivy',
    scanDir,
    cacheDir,
    schedule: process.env.SCHEDULE || '0 0 * * * *'
  };
}