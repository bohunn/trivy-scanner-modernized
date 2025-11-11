import { exec } from 'child_process';
import { promisify } from 'util';
import { TrivyResult, TrivyResource, TrivyVulnerability, TrivyVulnResult } from '../types';
import logger from '../utils/logger';

const execPromise = promisify(exec);

export class LocalScanService {
  /**
   * Scan local Docker images instead of Kubernetes workloads
   */
  async scanLocalImages(): Promise<{ [namespace: string]: TrivyResult }> {
    logger.info('Running in local development mode - scanning Docker images');

    try {
      // Get list of local Docker images
      const { stdout } = await execPromise('docker images --format "{{.Repository}}:{{.Tag}}" | grep -v "<none>"');
      const images = stdout.trim().split('\n').filter(img => img && !img.includes('<none>'));

      if (images.length === 0) {
        logger.warn('No local Docker images found to scan');
        return { 'local': { Resources: [] } };
      }

      logger.info(`Found ${images.length} local Docker images to scan`);

      const resources: TrivyResource[] = [];

      // Scan each image
      for (const image of images) {
        // Skip scanning scanner image itself to avoid recursion
        if (image.includes('trivy-scanner')) {
          continue;
        }

        logger.info(`Scanning local image: ${image}`);

        try {
          const scanResult = await this.scanDockerImage(image);
          resources.push(scanResult);
        } catch (error) {
          logger.warn(`Failed to scan image ${image}:`, error);
          // Continue scanning other images
        }
      }

      return {
        'local': {
          Resources: resources
        }
      };

    } catch (error) {
      logger.error('Failed to scan local images:', error);
      // Return mock data for development
      return this.getMockScanResults();
    }
  }

  private async scanDockerImage(image: string): Promise<TrivyResource> {
    const imageName = image.split('/').pop()?.split(':')[0] || image;
    const imageTag = image.split(':')[1] || 'latest';

    const resource: TrivyResource = {
      Kind: 'Container',
      Namespace: 'local',
      Name: imageName,
      Metadata: [{
        RepoTags: [image]
      }],
      Results: []
    };

    try {
      // Run Trivy on the Docker image
      const { stdout } = await execPromise(
        `trivy image --format json --quiet --severity HIGH,CRITICAL,MEDIUM,LOW ${image}`,
        { maxBuffer: 10 * 1024 * 1024 } // 10MB buffer
      );

      const trivyOutput = JSON.parse(stdout);

      // Convert Trivy output to our format
      if (trivyOutput.Results) {
        resource.Results = trivyOutput.Results.map((result: any): TrivyVulnResult => ({
          Target: result.Target || image,
          Class: result.Class || 'lang-pkgs',
          Type: result.Type || 'library',
          Vulnerabilities: result.Vulnerabilities || []
        }));
      }

    } catch (error) {
      logger.warn(`Trivy scan failed for ${image}, using mock data:`, error);
      // Add some mock vulnerabilities for testing
      resource.Results = [{
        Target: image,
        Class: 'os-pkgs',
        Type: 'alpine',
        Vulnerabilities: this.generateMockVulnerabilities()
      } as TrivyVulnResult];
    }

    return resource;
  }

  /**
   * Generate mock scan results for development when Trivy is not available
   */
  getMockScanResults(): { [namespace: string]: TrivyResult } {
    logger.info('Using mock scan data for local development');

    return {
      'local-dev': {
        Resources: [
          {
            Kind: 'Deployment',
            Namespace: 'local-dev',
            Name: 'mock-app',
            Metadata: [{
              RepoTags: ['mock-app:latest']
            }],
            Results: [{
              Target: 'mock-app:latest',
              Class: 'os-pkgs',
              Type: 'alpine',
              Vulnerabilities: this.generateMockVulnerabilities()
            } as TrivyVulnResult]
          },
          {
            Kind: 'Deployment',
            Namespace: 'local-dev',
            Name: 'test-service',
            Metadata: [{
              RepoTags: ['test-service:v1.0.0']
            }],
            Results: [{
              Target: 'test-service:v1.0.0',
              Class: 'lang-pkgs',
              Type: 'node',
              Vulnerabilities: this.generateMockVulnerabilities()
            } as TrivyVulnResult]
          }
        ]
      }
    };
  }

  private generateMockVulnerabilities(): TrivyVulnerability[] {
    const severities = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
    const vulnerabilities: TrivyVulnerability[] = [];

    // Generate a few mock vulnerabilities
    for (let i = 0; i < 5; i++) {
      vulnerabilities.push({
        VulnerabilityID: `CVE-2024-TEST-${1000 + i}`,
        PkgName: `test-package-${i}`,
        InstalledVersion: '1.0.0',
        FixedVersion: '1.0.1',
        Severity: severities[i % severities.length],
        Title: `Mock vulnerability ${i + 1}`,
        Description: `This is a mock vulnerability for testing in development`,
        PrimaryURL: `https://cve.mitre.org/cgi-bin/cvename.cgi?name=CVE-2024-TEST-${1000 + i}`,
        PublishedDate: new Date().toISOString()
      });
    }

    return vulnerabilities;
  }
}