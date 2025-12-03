import { ScanConfig, TrivyResult } from '../types';
import { mockScanResults, mockTrivyVersion } from '../fixtures/mockScanResults';
import logger from '../utils/logger';

/**
 * Mock implementation of TrivyService for local development.
 * Returns fixture data instead of running actual Trivy scans.
 * Enable with MOCK_SCAN_MODE=true environment variable.
 */
export class MockTrivyService {
  constructor() {
    logger.info('MockTrivyService initialized - using fixture data for scans');
  }

  async getTrivyVersion(): Promise<string> {
    return mockTrivyVersion;
  }

  async cleanOldScanResults(): Promise<void> {
    logger.info('[MOCK] Cleaned old scan results');
  }

  async updateDatabases(): Promise<void> {
    logger.info('[MOCK] Updated Trivy databases');
  }

  async loginToRegistry(registry: string, _username: string, _password: string): Promise<void> {
    logger.info(`[MOCK] Authenticated with registry: ${registry}`);
  }

  async scanNamespace(namespace: string, _namespaceValue: string): Promise<TrivyResult> {
    logger.info(`[MOCK] Scanning namespace: ${namespace}`);

    // Simulate scan delay (500ms - 2s)
    const delay = 500 + Math.random() * 1500;
    await new Promise(resolve => setTimeout(resolve, delay));

    // Return mock data if available, otherwise empty result
    const result = mockScanResults[namespace];
    if (result) {
      const resourceCount = result.Resources?.length ?? 0;
      const vulnCount =
        result.Resources?.reduce((acc, r) => {
          return (
            acc + (r.Results?.reduce((a, res) => a + (res.Vulnerabilities?.length ?? 0), 0) ?? 0)
          );
        }, 0) ?? 0;

      logger.info(
        `[MOCK] Found ${resourceCount} resources with ${vulnCount} vulnerabilities in ${namespace}`
      );
      return result;
    }

    logger.warn(`[MOCK] No fixture data for namespace: ${namespace}, returning empty result`);
    return { Resources: [] };
  }

  async performFullScan(config: ScanConfig): Promise<{ [namespace: string]: TrivyResult }> {
    const results: { [namespace: string]: TrivyResult } = {};

    logger.info('[MOCK] Starting full scan with fixture data');

    // Simulate cleanup
    await this.cleanOldScanResults();

    // Simulate database update
    await this.updateDatabases();

    // Simulate registry logins
    for (const [registry, username] of Object.entries(config.registries)) {
      await this.loginToRegistry(registry, username as string, 'mock-password');
    }

    // Scan namespaces
    for (const [namespace, namespaceValue] of Object.entries(config.namespaces)) {
      results[namespace] = await this.scanNamespace(namespace, namespaceValue as string);
    }

    logger.info('[MOCK] Full scan completed');
    return results;
  }
}
