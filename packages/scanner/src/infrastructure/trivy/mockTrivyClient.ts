/**
 * Mock Trivy client for testing and local development
 */

import { TrivyResult, ScanConfig } from '../../types';
import { TrivyClientInterface } from './trivyClient';
import { mockScanResults } from '../../fixtures/mockScanResults';
import logger from '../../utils/logger';

/**
 * MockTrivyClient provides fixture data for development without Kubernetes
 */
export class MockTrivyClient implements TrivyClientInterface {
  async getTrivyVersion(): Promise<string> {
    logger.info('[MOCK] Getting Trivy version');
    return '0.50.0-mock';
  }

  async performFullScan(config: ScanConfig): Promise<Record<string, TrivyResult>> {
    logger.info('[MOCK] Performing full scan with mock data');
    logger.info(`[MOCK] Configured namespaces: ${Object.keys(config.namespaces).join(', ')}`);

    // Simulate scan delay
    await this.simulateDelay(500, 2000);

    const results: Record<string, TrivyResult> = {};

    for (const namespace of Object.keys(config.namespaces)) {
      logger.info(`[MOCK] Scanning namespace: ${namespace}`);
      await this.simulateDelay(200, 500);
      results[namespace] = mockScanResults;
    }

    logger.info('[MOCK] Full scan completed');
    return results;
  }

  private async simulateDelay(minMs: number, maxMs: number): Promise<void> {
    const delay = Math.random() * (maxMs - minMs) + minMs;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
