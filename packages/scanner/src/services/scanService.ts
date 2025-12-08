/**
 * Scan orchestration service
 */

import { TrivyClient, TrivyClientInterface, MockTrivyClient } from '../infrastructure/trivy';
import { Database } from '../models/database';
import { ApiClient } from './apiClient';
import { ScanConfigLoader } from '../config';
import {
  Scan,
  ScanConfig,
  TrivyResource,
  TrivyResult,
  VulnerabilityInstance,
} from '../types';
import {
  filterSupportedResources,
  transformVulnerability,
  transformWorkload,
} from './scanResultProcessor';
import logger from '../utils/logger';

export interface ScanServiceDependencies {
  trivyClient?: TrivyClientInterface;
  database?: Database;
  apiClient?: ApiClient;
}

/**
 * ScanService orchestrates vulnerability scanning workflow
 */
export class ScanService {
  private readonly trivyClient: TrivyClientInterface;
  private readonly database: Database;
  private readonly apiClient: ApiClient;
  private isScanning = false;

  constructor(deps: ScanServiceDependencies = {}) {
    const mockMode = process.env.MOCK_SCAN_MODE === 'true';

    this.trivyClient = deps.trivyClient || (mockMode ? new MockTrivyClient() : new TrivyClient());
    this.database = deps.database || new Database();
    this.apiClient = deps.apiClient || new ApiClient();

    if (mockMode) {
      logger.info('MOCK_SCAN_MODE enabled - using MockTrivyClient');
    }
  }

  /**
   * Performs a scheduled scan using configuration from ScanConfigLoader
   */
  async performScheduledScan(label: string): Promise<void> {
    const configLoader = ScanConfigLoader.getInstance();
    const config = configLoader.loadConfig();

    if (Object.keys(config.namespaces).length === 0) {
      logger.warn('No namespaces configured for scanning');
      return;
    }

    await this.performScan(label, config);
  }

  /**
   * Performs a scan with the given configuration
   */
  async performScan(label: string, config: ScanConfig): Promise<void> {
    if (this.isScanning) {
      logger.warn(`Another scan is already running! Not executing ${label} scan!`);
      return;
    }

    this.isScanning = true;
    logger.info(`${label} scan triggered...`);

    let scanId: number | null = null;

    try {
      scanId = await this.createScanRecord(label, config);
      const scanResults = await this.trivyClient.performFullScan(config);
      await this.processScanResults(scanId, scanResults);
      await this.database.updateScanStatus(scanId, 'completed', new Date());

      logger.info(`${label} scan completed successfully`);
      await this.sendToApiSafely(scanId);
    } catch (error) {
      logger.error(`${label} scan failed:`, error);
      if (scanId) {
        await this.database.updateScanStatus(scanId, 'failed', new Date());
      }
      throw error;
    } finally {
      this.isScanning = false;
    }
  }

  /**
   * Creates a new scan record in the database
   */
  private async createScanRecord(label: string, config: ScanConfig): Promise<number> {
    const scanId = await this.database.createScan({
      namespace: 'all',
      scan_label: label,
      status: 'running',
      started_at: new Date(),
      trivy_version: await this.trivyClient.getTrivyVersion(),
      scan_config: config,
    });

    logger.info(`Created scan record with ID: ${scanId}`);
    return scanId;
  }

  /**
   * Processes scan results from all namespaces
   */
  private async processScanResults(
    scanId: number,
    scanResults: Record<string, TrivyResult>
  ): Promise<void> {
    logger.info('Processing scan results...');

    for (const [namespace, result] of Object.entries(scanResults)) {
      if (!result.Resources) {
        logger.warn(`No resources found for namespace: ${namespace}`);
        continue;
      }

      const supportedResources = filterSupportedResources(result.Resources);
      for (const resource of supportedResources) {
        await this.processResource(scanId, namespace, resource);
      }
    }

    logger.info('Finished processing scan results');
  }

  /**
   * Processes a single resource and its vulnerabilities
   */
  private async processResource(
    scanId: number,
    namespace: string,
    resource: TrivyResource
  ): Promise<void> {
    const now = new Date();
    const workload = transformWorkload(resource, scanId, now);
    workload.namespace = resource.Namespace || namespace;

    if (resource.Error) {
      logger.warn(
        `Error in resource ${resource.Kind} ${resource.Namespace}/${resource.Name}: ${resource.Error}`
      );
      await this.database.createWorkload(workload);
      return;
    }

    const workloadId = await this.database.createWorkload(workload);
    const currentVulnerabilityIds = await this.processResourceVulnerabilities(
      scanId,
      workloadId,
      resource
    );

    await this.autoResolveOldVulnerabilities(workloadId, scanId, currentVulnerabilityIds, resource.Name);
  }

  /**
   * Processes all vulnerabilities for a resource
   */
  private async processResourceVulnerabilities(
    scanId: number,
    workloadId: number,
    resource: TrivyResource
  ): Promise<number[]> {
    const currentVulnerabilityIds: number[] = [];

    if (!resource.Results) {
      return currentVulnerabilityIds;
    }

    const now = new Date();

    for (const result of resource.Results) {
      if (!result.Vulnerabilities) continue;

      for (const vuln of result.Vulnerabilities) {
        const vulnerabilityId = await this.processVulnerability(
          scanId,
          workloadId,
          result.Class,
          result.Type,
          vuln,
          now
        );
        if (vulnerabilityId) {
          currentVulnerabilityIds.push(vulnerabilityId);
        }
      }
    }

    return currentVulnerabilityIds;
  }

  /**
   * Processes a single vulnerability
   */
  private async processVulnerability(
    scanId: number,
    workloadId: number,
    vulnClass: string,
    vulnType: string,
    trivyVuln: unknown,
    timestamp: Date
  ): Promise<number | null> {
    try {
      const vulnerability = transformVulnerability(
        trivyVuln as import('../types').TrivyVulnerability,
        vulnClass,
        vulnType,
        timestamp
      );
      const vulnerabilityId = await this.database.upsertVulnerability(vulnerability);

      const instance: Omit<VulnerabilityInstance, 'id'> = {
        vulnerability_id: vulnerabilityId,
        workload_id: workloadId,
        scan_id: scanId,
        status: 'open',
        created_at: timestamp,
      };

      await this.database.createVulnerabilityInstance(instance);
      return vulnerabilityId;
    } catch (error) {
      logger.error('Failed to process vulnerability:', error);
      return null;
    }
  }

  /**
   * Auto-resolves vulnerabilities not found in the current scan
   */
  private async autoResolveOldVulnerabilities(
    workloadId: number,
    scanId: number,
    currentVulnerabilityIds: number[],
    workloadName: string
  ): Promise<void> {
    const autoResolvedCount = await this.database.autoResolveVulnerabilities(
      workloadId,
      scanId,
      currentVulnerabilityIds
    );

    if (autoResolvedCount > 0) {
      logger.info(
        `Auto-resolved ${autoResolvedCount} vulnerabilities for workload ${workloadName} (ID: ${workloadId})`
      );
    }
  }

  /**
   * Sends scan data to API service, handling errors gracefully
   */
  private async sendToApiSafely(scanId: number): Promise<void> {
    try {
      await this.sendDataToApi(scanId);
    } catch (apiError) {
      logger.warn(
        'Failed to send data to API service, but scan completed successfully:',
        apiError
      );
    }
  }

  /**
   * Sends scan data to the API service
   */
  private async sendDataToApi(scanId: number): Promise<void> {
    logger.info('Preparing scan data for API service...');

    const scan = await this.database.getScanById(scanId);
    if (!scan) {
      throw new Error(`Scan ${scanId} not found`);
    }

    const workloads = await this.database.getWorkloadsByScanId(scanId);
    const vulnerabilityInstances = await this.database.getVulnerabilityInstancesByScanId(scanId);

    const workloadsWithVulns = await this.buildWorkloadsWithVulnerabilities(
      workloads,
      vulnerabilityInstances
    );

    const payload = this.buildApiPayload(scan, workloadsWithVulns, vulnerabilityInstances);
    const result = await this.apiClient.sendScanData(
      payload.scan,
      payload.workloads,
      payload.instances
    );

    if (result) {
      logger.info('Successfully sent scan data to API service', {
        scanId: result.scanId,
        vulnerabilities: result.vulnerabilities,
        workloads: result.workloads,
        criticalVulns: result.criticalVulns,
      });

      if (result.criticalVulns > 0) {
        const highSevVulns = await this.database.getHighSeverityVulnerabilities(scanId);
        await this.apiClient.notifyHighSeverityVulnerabilities(highSevVulns);
      }
    }
  }

  /**
   * Builds workloads with their associated vulnerabilities
   */
  private async buildWorkloadsWithVulnerabilities(
    workloads: import('../types').Workload[],
    vulnerabilityInstances: VulnerabilityInstance[]
  ): Promise<Array<import('../types').Workload & { vulnerabilities: import('../types').Vulnerability[] }>> {
    return Promise.all(
      workloads.map(async workload => {
        const workloadVulns = vulnerabilityInstances.filter(
          vi => vi.workload_id === workload.id
        );
        const vulnerabilities = await Promise.all(
          workloadVulns.map(async vi => {
            const vuln = await this.database.getVulnerabilityById(vi.vulnerability_id);
            if (!vuln) throw new Error(`Vulnerability ${vi.vulnerability_id} not found`);
            return vuln;
          })
        );

        return { ...workload, vulnerabilities };
      })
    );
  }

  /**
   * Builds the API payload, stripping database-specific fields
   */
  private buildApiPayload(
    scan: Scan,
    workloadsWithVulns: Array<import('../types').Workload & { vulnerabilities: import('../types').Vulnerability[] }>,
    vulnerabilityInstances: VulnerabilityInstance[]
  ) {
    // Strip database-specific fields
    const { id: _scanId, ...scanWithoutId } = scan as Scan & { updated_at?: Date };
    delete (scanWithoutId as Record<string, unknown>).updated_at;

    const workloads = workloadsWithVulns.map(w => {
      const { id: _wId, vulnerabilities, ...workload } = w as typeof w & {
        last_scan_id?: number;
        updated_at?: Date;
      };
      delete (workload as Record<string, unknown>).last_scan_id;
      delete (workload as Record<string, unknown>).updated_at;

      return {
        ...workload,
        vulnerabilities: vulnerabilities.map(({ id: _vId, ...vuln }) => vuln),
      };
    });

    const instances = vulnerabilityInstances.map(vi => ({
      vulnerability_id: vi.vulnerability_id,
      workload_id: vi.workload_id,
      scan_id: vi.scan_id,
      status: vi.status,
      created_at: vi.created_at,
    }));

    return { scan: scanWithoutId, workloads, instances };
  }

  /**
   * Filters supported Kubernetes resources (exposed for testing)
   */
  filterSupportedResources(resources: TrivyResource[]): TrivyResource[] {
    return filterSupportedResources(resources);
  }

  /**
   * Cleans up resources
   */
  async cleanup(): Promise<void> {
    await this.database.close();
  }
}
