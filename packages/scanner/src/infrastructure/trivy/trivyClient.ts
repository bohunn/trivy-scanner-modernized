/**
 * Trivy CLI client - handles all Trivy command execution
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import { TrivyResult, ScanConfig } from '../../types';
import { TrivyConfig, loadTrivyConfig } from '../../config';
import { validateNamespace } from '../../validators';
import { ensureDirectory, cleanJsonFiles, readJsonFile } from '../../utils';
import { TrivyArgBuilder } from './trivyArgBuilder';
import { DockerAuthClient } from '../docker/dockerAuth';
import logger from '../../utils/logger';
import * as path from 'path';

const execFileAsync = promisify(execFile);

export interface TrivyClientInterface {
  getTrivyVersion(): Promise<string>;
  performFullScan(config: ScanConfig): Promise<Record<string, TrivyResult>>;
}

/**
 * TrivyClient handles all interactions with the Trivy CLI
 */
export class TrivyClient implements TrivyClientInterface {
  private readonly config: TrivyConfig;
  private readonly argBuilder: TrivyArgBuilder;
  private readonly dockerAuth: DockerAuthClient;

  constructor(trivyConfig?: TrivyConfig) {
    this.config = trivyConfig || loadTrivyConfig();
    this.argBuilder = new TrivyArgBuilder({ cacheDir: this.config.cacheDir });
    this.dockerAuth = new DockerAuthClient();

    ensureDirectory(this.config.scanDir);
    ensureDirectory(this.config.cacheDir);
  }

  /**
   * Gets the installed Trivy version
   */
  async getTrivyVersion(): Promise<string> {
    try {
      const { stdout } = await execFileAsync(this.config.binaryPath, ['--version']);
      const versionMatch = stdout.match(/Version: ([\d.]+)/);
      return versionMatch ? versionMatch[1] : 'unknown';
    } catch (error) {
      logger.error('Failed to get Trivy version:', error);
      return 'unknown';
    }
  }

  /**
   * Performs a full scan of all configured namespaces
   */
  async performFullScan(config: ScanConfig): Promise<Record<string, TrivyResult>> {
    const results: Record<string, TrivyResult> = {};

    await this.cleanOldResults();
    await this.updateDatabases();
    await this.authenticateRegistries(config);

    for (const [namespaceKey, namespaceValue] of Object.entries(config.namespaces)) {
      try {
        results[namespaceKey] = await this.scanNamespace(namespaceKey, namespaceValue as string);
      } catch (error) {
        logger.error(`Failed to scan namespace ${namespaceKey}, continuing with others`);
        results[namespaceKey] = { Resources: [] };
      }
    }

    return results;
  }

  /**
   * Scans a single Kubernetes namespace
   */
  async scanNamespace(namespaceKey: string, namespaceValue: string): Promise<TrivyResult> {
    const validatedNamespace = validateNamespace(namespaceValue);
    const reportPath = path.join(this.config.scanDir, `${namespaceKey}.json`);
    const args = this.argBuilder.buildK8sScanArgs(validatedNamespace, reportPath);

    logger.info(`Scanning namespace "${namespaceKey}" (${validatedNamespace})`);

    try {
      await execFileAsync(this.config.binaryPath, args, { maxBuffer: 1024 * 5000 });
      logger.info(`Successfully scanned ${namespaceKey}`);
      return readJsonFile<TrivyResult>(reportPath);
    } catch (error) {
      logger.error(`Failed to scan namespace ${namespaceKey}:`, error);
      throw error;
    }
  }

  /**
   * Updates Trivy vulnerability databases
   */
  private async updateDatabases(): Promise<void> {
    logger.info('Updating Trivy databases...');

    try {
      const dbArgs = this.argBuilder.buildDbDownloadArgs(this.config.dbRepo);
      await execFileAsync(this.config.binaryPath, dbArgs);
      logger.info('Updated vulnerability database');
    } catch (error) {
      logger.error('Failed to update vulnerability database:', error);
      throw error;
    }

    try {
      const javaDbArgs = this.argBuilder.buildJavaDbDownloadArgs(this.config.javaDbRepo);
      await execFileAsync(this.config.binaryPath, javaDbArgs);
      logger.info('Updated Java database');
    } catch (error) {
      logger.error('Failed to update Java database:', error);
      throw error;
    }
  }

  /**
   * Authenticates with configured Docker registries
   */
  private async authenticateRegistries(config: ScanConfig): Promise<void> {
    for (const [registry, username] of Object.entries(config.registries)) {
      const password = config.auths[registry];
      if (password) {
        try {
          await this.dockerAuth.login(registry, username as string, password as string);
        } catch (error) {
          logger.warn(
            `Failed to login to registry ${registry}, continuing without authentication:`,
            error
          );
        }
      } else {
        logger.warn(`No password found for registry ${registry}`);
      }
    }
  }

  /**
   * Removes old scan result files
   */
  private async cleanOldResults(): Promise<void> {
    cleanJsonFiles(this.config.scanDir);
  }
}
