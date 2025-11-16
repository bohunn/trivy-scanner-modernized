import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import { ScanConfig, TrivyResult } from '../types';
import logger from '../utils/logger';

const execAsync = promisify(exec);

export class TrivyService {
  private readonly trivyBinary: string;
  private readonly scanDir: string;
  private readonly cacheDir: string;
  private readonly dbRepo: string;
  private readonly javaDbRepo: string;

  constructor() {
    this.trivyBinary = process.env.TRIVY || 'trivy';
    this.scanDir = process.env.SCANDIR || '/tmp/trivy/scans';
    this.cacheDir = process.env.CACHEDIR || '/tmp/trivy/cache';
    this.dbRepo =
      process.env.DB_REPO || 'ghcr.io/aquasecurity/trivy-db';
    this.javaDbRepo =
      process.env.JAVA_DB_REPO ||
      'ghcr.io/aquasecurity/trivy-java-db';

    this.createDirIfNotExists(this.scanDir);
    this.createDirIfNotExists(this.cacheDir);
  }

  private createDirIfNotExists(dir: string): void {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
        logger.info(`Created directory: ${dir}`);
      }
    } catch (error) {
      logger.warn(
        `Could not create directory ${dir}, will try to use existing or fallback:`,
        error instanceof Error ? error.message : String(error)
      );
      // Try to create a fallback directory in a location we have write access to
      const fallbackDir = dir.replace('/tmp/trivy', '/tmp');
      try {
        if (!fs.existsSync(fallbackDir)) {
          fs.mkdirSync(fallbackDir, { recursive: true, mode: 0o755 });
          logger.info(`Created fallback directory: ${fallbackDir}`);
        }
      } catch (fallbackError) {
        logger.error(
          `Could not create fallback directory ${fallbackDir}:`,
          fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
        );
      }
    }
  }

  private getTrivyOptions(): Record<string, string | null> {
    return {
      scanners: 'vuln',
      report: 'all',
      format: 'json',
      severity: 'CRITICAL,HIGH',
      'disable-node-collector': null,
      'no-progress': null,
      'skip-db-update': null,
      'skip-java-db-update': null,
      'cache-dir': this.cacheDir,
      timeout: '30m',
    };
  }

  private buildTrivyArgs(): string {
    const options = this.getTrivyOptions();
    return Object.keys(options)
      .map(key => `--${key}${options[key] ? `=${options[key]}` : ''}`)
      .join(' ');
  }

  async getTrivyVersion(): Promise<string> {
    try {
      const { stdout } = await execAsync(`${this.trivyBinary} --version`);
      const versionMatch = stdout.match(/Version: ([\d.]+)/);
      return versionMatch ? versionMatch[1] : 'unknown';
    } catch (error) {
      logger.error('Failed to get Trivy version:', error);
      return 'unknown';
    }
  }

  async cleanOldScanResults(): Promise<void> {
    try {
      await execAsync(`rm -f ${this.scanDir}/*.json`);
      logger.info('Cleaned old scan results');
    } catch {
      logger.info('No old scan results to clean');
    }
  }

  async updateDatabases(): Promise<void> {
    logger.info('Updating Trivy databases...');

    try {
      await execAsync(
        `${this.trivyBinary} image --download-db-only --db-repository=${this.dbRepo} --cache-dir=${this.cacheDir}`
      );
      logger.info('Updated vulnerability database');
    } catch (error) {
      logger.error('Failed to update vulnerability database:', error);
      throw error;
    }

    try {
      await execAsync(
        `${this.trivyBinary} image --download-java-db-only --java-db-repository=${this.javaDbRepo} --cache-dir=${this.cacheDir}`
      );
      logger.info('Updated Java database');
    } catch (error) {
      logger.error('Failed to update Java database:', error);
      throw error;
    }
  }

  async loginToRegistry(registry: string, username: string, password: string): Promise<void> {
    logger.info(`Setting up registry authentication for "${registry}"`);

    try {
      // Use Docker CLI for registry login as Trivy relies on Docker credentials
      const cmd = `docker login --username '${username}' --password-stdin ${registry}`;
      const child = exec(cmd);

      if (child.stdin) {
        child.stdin.write(password);
        child.stdin.end();
      }

      let stderr = '';
      let stdout = '';

      if (child.stderr) {
        child.stderr.on('data', data => {
          stderr += data.toString();
        });
      }

      if (child.stdout) {
        child.stdout.on('data', data => {
          stdout += data.toString();
        });
      }

      await new Promise((resolve, reject) => {
        child.on('close', code => {
          if (code === 0) {
            logger.info(`Successfully authenticated with ${registry}`);
            resolve(void 0);
          } else {
            logger.error(`Registry authentication failed for ${registry}: code ${code}`);
            if (stderr) logger.error(`Registry auth stderr: ${stderr.trim()}`);
            if (stdout) logger.error(`Registry auth stdout: ${stdout.trim()}`);
            reject(
              new Error(
                `Registry authentication failed with code ${code}: ${stderr.trim() || stdout.trim()}`
              )
            );
          }
        });
        child.on('error', reject);
      });
    } catch (error) {
      logger.error(`Failed to authenticate with registry ${registry}:`, error);
      throw error;
    }
  }

  async scanNamespace(namespace: string, namespaceValue: string): Promise<TrivyResult> {
    const reportPath = `${this.scanDir}/${namespace}.json`;
    const trivyArgs = this.buildTrivyArgs();
    const cmd = `${this.trivyBinary} k8s ${trivyArgs} --include-namespaces=${namespaceValue} > '${reportPath}'`;

    logger.info(`Scanning namespace "${namespace}" (${namespaceValue})`);

    try {
      await execAsync(cmd, { maxBuffer: 1024 * 5000 });
      logger.info(`Successfully scanned ${namespace}`);

      return JSON.parse(fs.readFileSync(reportPath, 'utf8')) as TrivyResult;
    } catch (error) {
      logger.error(`Failed to scan namespace ${namespace}:`, error);
      throw error;
    }
  }

  async performFullScan(config: ScanConfig): Promise<{ [namespace: string]: TrivyResult }> {
    const results: { [namespace: string]: TrivyResult } = {};

    // Clean old results
    await this.cleanOldScanResults();

    // Update databases
    await this.updateDatabases();

    // Login to registries
    for (const [registry, username] of Object.entries(config.registries)) {
      const password = config.auths[registry];
      if (password) {
        try {
          await this.loginToRegistry(registry, username as string, password as string);
        } catch (error) {
          logger.warn(
            `Failed to login to registry ${registry}, continuing scan without registry authentication:`,
            error
          );
        }
      } else {
        logger.warn(`No password found for registry ${registry}`);
      }
    }

    // Scan namespaces
    for (const [namespace, namespaceValue] of Object.entries(config.namespaces)) {
      try {
        results[namespace] = await this.scanNamespace(namespace, namespaceValue as string);
      } catch {
        logger.error(`Failed to scan namespace ${namespace}, continuing with others`);
        results[namespace] = { Resources: [] };
      }
    }

    return results;
  }
}
