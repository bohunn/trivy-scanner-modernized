import { TrivyService } from './trivyService';
import { MockTrivyService } from './mockTrivyService';
import { Database } from '../models/database';
import { ApiClient } from './apiClient';
import { ConfigService } from './configService';
import {
  Scan,
  ScanConfig,
  TrivyResource,
  TrivyResult,
  Vulnerability,
  VulnerabilityInstance,
  Workload,
} from '../types';
import logger from '../utils/logger';

type TrivyServiceInterface = TrivyService | MockTrivyService;

export class ScanService {
  private trivyService: TrivyServiceInterface;
  private database: Database;
  private apiClient: ApiClient;
  private isScanning = false;

  constructor() {
    const mockMode = process.env.MOCK_SCAN_MODE === 'true';
    if (mockMode) {
      logger.info('MOCK_SCAN_MODE enabled - using MockTrivyService');
      this.trivyService = new MockTrivyService();
    } else {
      this.trivyService = new TrivyService();
    }
    this.database = new Database();
    this.apiClient = new ApiClient();
  }

  async performScheduledScan(label: string): Promise<void> {
    const configService = ConfigService.getInstance();
    const config = configService.loadConfig();

    if (Object.keys(config.namespaces).length === 0) {
      logger.warn('No namespaces configured for scanning');
      return;
    }

    await this.performScan(label, config);
  }

  async performScan(label: string, config: ScanConfig): Promise<void> {
    if (this.isScanning) {
      logger.warn(`Another scan is already running! Not executing ${label} scan!`);
      return;
    }

    this.isScanning = true;
    logger.info(`${label} scan triggered...`);

    let scanId: number | null = null;

    try {
      // Create scan record
      scanId = await this.database.createScan({
        namespace: 'all', // We'll update this logic later for multiple namespaces
        scan_label: label,
        status: 'running',
        started_at: new Date(),
        trivy_version: await this.trivyService.getTrivyVersion(),
        scan_config: config,
      });

      logger.info(`Created scan record with ID: ${scanId}`);

      // Perform the actual scanning
      const scanResults = await this.trivyService.performFullScan(config);

      // Process and store results
      await this.processScanResults(scanId, scanResults);

      // Mark scan as completed
      await this.database.updateScanStatus(scanId, 'completed', new Date());
      logger.info(`${label} scan completed successfully`);

      // Send data to API service if enabled
      try {
        await this.sendDataToApi(scanId);
      } catch (apiError) {
        logger.warn(
          'Failed to send data to API service, but scan completed successfully:',
          apiError
        );
      }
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

  private async processScanResults(
    scanId: number,
    scanResults: { [namespace: string]: TrivyResult }
  ): Promise<void> {
    logger.info('Processing scan results...');

    for (const [namespace, result] of Object.entries(scanResults)) {
      if (!result.Resources) {
        logger.warn(`No resources found for namespace: ${namespace}`);
        continue;
      }

      for (const resource of result.Resources) {
        await this.processResource(scanId, namespace, resource);
      }
    }

    logger.info('Finished processing scan results');
  }

  private async processResource(
    scanId: number,
    namespace: string,
    resource: TrivyResource
  ): Promise<void> {
    // Filter supported resources
    if (!this.filterSupportedResources([resource]).length) {
      return; // Skip unsupported resource types
    }

    const now = new Date();
    const workload = this.createWorkloadFromResource(resource, scanId, now);

    // Override namespace if provided in resource
    workload.namespace = resource.Namespace || namespace;

    if (resource.Error) {
      logger.warn(
        `Error in resource ${resource.Kind} ${resource.Namespace}/${resource.Name}: ${resource.Error}`
      );
      // Still create the workload record but without vulnerabilities
      await this.database.createWorkload(workload);
      return;
    }

    const workloadId = await this.database.createWorkload(workload);

    // Track vulnerability IDs found in this scan for this workload
    const currentVulnerabilityIds: number[] = [];

    // Process vulnerabilities
    if (resource.Results) {
      for (const result of resource.Results) {
        if (result.Vulnerabilities) {
          for (const vuln of result.Vulnerabilities) {
            const vulnerabilityId = await this.processVulnerability(
              scanId,
              workloadId,
              result.Class,
              result.Type,
              vuln
            );
            if (vulnerabilityId) {
              currentVulnerabilityIds.push(vulnerabilityId);
            }
          }
        }
      }
    }

    // Auto-resolve vulnerabilities that are no longer present in this scan
    const autoResolvedCount = await this.database.autoResolveVulnerabilities(
      workloadId,
      scanId,
      currentVulnerabilityIds
    );

    if (autoResolvedCount > 0) {
      logger.info(
        `Auto-resolved ${autoResolvedCount} vulnerabilities for workload ${resource.Name} (ID: ${workloadId})`
      );
    }
  }

  private async processVulnerability(
    scanId: number,
    workloadId: number,
    vulnClass: string,
    vulnType: string,
    trivyVuln: any
  ): Promise<number | null> {
    const now = new Date();
    const vulnerability = this.createVulnerabilityFromTrivy(trivyVuln, vulnClass, vulnType, now);
    const vulnerabilityId = await this.database.upsertVulnerability(vulnerability);

    // Create vulnerability instance (link between vulnerability and workload)
    const instance: Omit<VulnerabilityInstance, 'id'> = {
      vulnerability_id: vulnerabilityId,
      workload_id: workloadId,
      scan_id: scanId,
      status: 'open',
      created_at: now,
    };

    await this.database.createVulnerabilityInstance(instance);

    return vulnerabilityId;
  }

  createVulnerabilityFromTrivy(
    trivyVuln: any,
    vulnClass: string,
    vulnType: string,
    timestamp: Date
  ) : Omit<Vulnerability, 'id'> {

    // Validate required fields
    if (!trivyVuln.VulnerabilityID || typeof trivyVuln.VulnerabilityID !== 'string') {
      throw new Error('Missing required field: VulnerabilityID');
    }
    if (!trivyVuln.PkgName || typeof trivyVuln.PkgName !== 'string') {
      throw new Error('Missing required field: PkgName');
    }
    if (!trivyVuln.Severity || typeof trivyVuln.Severity !== 'string') {
      throw new Error('Missing required field: Severity');
    }

    // Sanitize input data
    const sanitizeString = (str: string | undefined): string | undefined => {
      if (!str) return undefined;
      return str
        .replace(/<[^?]*>/g, '') // Remove HTML tags
        .replace(/[\x00-\x1F\x7F]/g, '') // Remove control characters
        .replace(/\n+/g, '') // Replace newlines with spaces
        .trim()
    };

    // Parse date safely
    const parseDate = (dateStr: string | undefined): Date | undefined => {
      if (!dateStr) return undefined;
      try {
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? undefined : date;
      } catch {
        return undefined;
      }
    };

    return {
      cve_id: trivyVuln.VulnerabilityID,
      package_name: sanitizeString(trivyVuln.PkgName)!,
      package_version: trivyVuln.InstalledVersion,
      severity: trivyVuln.Severity as any,
      title: sanitizeString(trivyVuln.Title),
      description: sanitizeString(trivyVuln.Description),
      primary_url: trivyVuln.PrimaryUrl,
      published_date: parseDate(trivyVuln.PublishedDate),
      fixed_version: trivyVuln.FixedVersion,
      scanner_type: `${vulnClass}/${vulnType}`,
      first_detected: timestamp,
      last_seen: timestamp
    };
  }

  createWorkloadFromResource(
    resource: TrivyResource,
    scanId: number,
    timestamp: Date
  ): Omit<Workload, 'id'> {
    const parseDate = (dateStr: string | undefined): Date | undefined => {
      if (!dateStr) return undefined;
      try {
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? undefined : date;
      } catch {
        return undefined;
      }
    };

    // Try to get image name from RepoTags first (both array and object patterns)
    let fullImageName =
      resource.Metadata?.[0]?.RepoTags?.[0] || (resource.Metadata as any)?.RepoTags?.[0];

    // If RepoTags is not available, try to extract from error message
    if (!fullImageName && resource.Error) {
      const imageMatch = resource.Error.match(/unable to find the specified image "([^"]+)"/);
      if (imageMatch) {
        fullImageName = imageMatch[1];
      }
    }

    // Split image name and tag
    let imageName: string | undefined;
    let imageTag: string | undefined;

    if (fullImageName) {
      const parts = fullImageName.split(':');
      if (parts.length === 2) {
        imageName = parts[0];
        imageTag = parts[1];
      } else {
        imageName = fullImageName;
        imageTag = 'latest'; // Default tag when not specified
      }
    }

    return {
      scan_id: scanId,
      namespace: resource.Namespace,
      name: resource.Name,
      kind: resource.Kind as any,
      image_name: imageName,
      image_tag: imageTag,
      image_created: parseDate(
        resource.Metadata?.[0]?.ImageConfig?.created ||
          (resource.Metadata as any)?.ImageConfig?.created
      ),
      base_image_created: parseDate(
        resource.Metadata?.[0]?.ImageConfig?.history?.[0]?.created ||
          (resource.Metadata as any)?.ImageConfig?.history?.[0]?.created
      ),
      created_at: timestamp,
    };
  }

  // Exposed for testing - filters supported Kubernetes resources
  filterSupportedResources(resources: TrivyResource[]): TrivyResource[] {
    const supportedKinds = ['Deployment', 'StatefulSet', 'Pod', 'CronJob'];
    return resources.filter(resource => supportedKinds.includes(resource.Kind));
  }

  private async sendDataToApi(scanId: number): Promise<void> {
    logger.info('Preparing scan data for API service...');

    // Get scan details
    const scan = await this.database.getScanById(scanId);
    if (!scan) {
      throw new Error(`Scan ${scanId} not found`);
    }

    // Get all workloads for this scan
    const workloads = await this.database.getWorkloadsByScanId(scanId);

    // Get all vulnerabilities and instances for this scan
    const vulnerabilityInstances = await this.database.getVulnerabilityInstancesByScanId(scanId);

    // Group vulnerabilities by workload
    const workloadsWithVulns = await Promise.all(
      workloads.map(async workload => {
        const workloadVulns = vulnerabilityInstances.filter(vi => vi.workload_id === workload.id);
        const vulnerabilities = await Promise.all(
          workloadVulns.map(async vi => {
            const vuln = await this.database.getVulnerabilityById(vi.vulnerability_id);
            if (!vuln) throw new Error(`Vulnerability ${vi.vulnerability_id} not found`);
            return vuln;
          })
        );

        return {
          ...workload,
          vulnerabilities,
        };
      })
    );

    // Strip database-specific fields before sending to API (API expects data without these fields)
    const {
      id: _scanId,
      updated_at: _updatedAt,
      ...scanWithoutId
    } = scan as Scan & { updated_at?: Date };
    const workloadsWithoutIds = workloadsWithVulns.map(w => {
      const {
        id: _wId,
        last_scan_id: _lastScanId,
        updated_at: _wUpdatedAt,
        vulnerabilities,
        ...workload
      } = w as typeof w & { last_scan_id?: number; updated_at?: Date };
      return {
        ...workload,
        vulnerabilities: vulnerabilities.map(({ id: _vId, ...vuln }) => vuln),
      };
    });
    // Explicitly select only the fields that the API expects for vulnerability_instances
    // This ensures we don't send database-specific fields like 'id', 'resolution_type', etc.
    const instancesWithoutIds = vulnerabilityInstances.map(vi => ({
      vulnerability_id: vi.vulnerability_id,
      workload_id: vi.workload_id,
      scan_id: vi.scan_id,
      status: vi.status,
      created_at: vi.created_at,
    }));

    // Send to API
    const result = await this.apiClient.sendScanData(
      scanWithoutId,
      workloadsWithoutIds,
      instancesWithoutIds
    );

    if (result) {
      logger.info('Successfully sent scan data to API service', {
        scanId: result.scanId,
        vulnerabilities: result.vulnerabilities,
        workloads: result.workloads,
        criticalVulns: result.criticalVulns,
      });

      // Send high-severity notifications if there are any
      if (result.criticalVulns > 0) {
        const highSevVulns = await this.database.getHighSeverityVulnerabilities(scanId);
        await this.apiClient.notifyHighSeverityVulnerabilities(highSevVulns);
      }
    }
  }

  async cleanup(): Promise<void> {
    await this.database.close();
  }
}
