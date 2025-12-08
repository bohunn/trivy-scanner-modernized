/**
 * Scanner configuration - namespaces, registries, authentication
 */

import * as fs from 'fs';
import * as yaml from 'yaml';
import { ScanConfig } from '../types';
import logger from '../utils/logger';

/**
 * ScanConfigLoader handles loading and caching of scan configuration
 * Supports YAML files and environment variable fallback
 */
export class ScanConfigLoader {
  private static instance: ScanConfigLoader;
  private config: ScanConfig | null = null;

  private constructor() {}

  static getInstance(): ScanConfigLoader {
    if (!ScanConfigLoader.instance) {
      ScanConfigLoader.instance = new ScanConfigLoader();
    }
    return ScanConfigLoader.instance;
  }

  /**
   * Resets the singleton instance (useful for testing)
   */
  static resetInstance(): void {
    ScanConfigLoader.instance = null as unknown as ScanConfigLoader;
  }

  /**
   * Loads and caches scan configuration
   */
  loadConfig(): ScanConfig {
    if (this.config) {
      return this.config;
    }

    const configPath = process.env.SCANNER_CONFIG_PATH || '/app/config/config.yaml';

    try {
      if (fs.existsSync(configPath)) {
        this.config = this.loadFromYaml(configPath);
        logger.info('Loaded scanner configuration from file');
      } else {
        this.config = this.loadFromEnvironment();
        logger.info('Loaded scanner configuration from environment variables');
      }
    } catch (error) {
      logger.error('Failed to load configuration:', error);
      this.config = this.loadFromEnvironment();
    }

    return this.config;
  }

  private loadFromYaml(configPath: string): ScanConfig {
    const configFile = fs.readFileSync(configPath, 'utf8');
    const yamlConfig = yaml.parse(configFile);

    return {
      namespaces: yamlConfig.namespaces || {},
      registries: yamlConfig.registries || {},
      auths: this.loadRegistryAuth(yamlConfig.registries || {}),
    };
  }

  private loadFromEnvironment(): ScanConfig {
    return {
      namespaces: {
        default: process.env.DEFAULT_NAMESPACE || 'default',
      },
      registries: {},
      auths: {},
    };
  }

  private loadRegistryAuth(registries: Record<string, string>): Record<string, string> {
    const auths: Record<string, string> = {};

    for (const registry of Object.keys(registries)) {
      const authValue = this.getRegistryAuth(registry);
      if (authValue) {
        auths[registry] = authValue;
        logger.info(`Loaded auth for registry: ${registry}`);
      } else {
        logger.warn(`No authentication found for registry: ${registry}`);
      }
    }

    return auths;
  }

  private getRegistryAuth(registry: string): string | undefined {
    // First try mounted secret files
    const secretPath = process.env.REGISTRY_AUTH_PATH;
    if (secretPath && fs.existsSync(secretPath)) {
      const auth = this.getAuthFromFile(registry, secretPath);
      if (auth) return auth;
    }

    // Fallback to environment variables
    return this.getAuthFromEnv(registry);
  }

  private getAuthFromFile(registry: string, secretPath: string): string | undefined {
    const patterns = [
      registry,
      registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase(),
      registry.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase(),
      `REGISTRY_AUTH_${registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
      `REGISTRY_AUTH_${registry.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}`,
    ];

    for (const pattern of patterns) {
      const filePath = `${secretPath}/${pattern}`;
      try {
        if (fs.existsSync(filePath)) {
          const value = fs.readFileSync(filePath, 'utf8').trim();
          if (value) {
            logger.debug(`Found auth for ${registry} using file: ${pattern}`);
            return value;
          }
        }
      } catch (error) {
        logger.debug(`Error reading auth file ${filePath}:`, error);
      }
    }

    return undefined;
  }

  private getAuthFromEnv(registry: string): string | undefined {
    const normalizedName = registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();
    const patterns = [
      normalizedName,
      `REGISTRY_AUTH_${normalizedName}`,
      `REGISTRY_${Buffer.from(registry).toString('base64').replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
      registry,
    ];

    for (const pattern of patterns) {
      const value = process.env[pattern];
      if (value) {
        logger.debug(`Found auth for ${registry} using env pattern: ${pattern}`);
        return value;
      }
    }

    return undefined;
  }

  getNamespaces(): Record<string, string> {
    return this.loadConfig().namespaces;
  }

  getRegistries(): Record<string, string> {
    return this.loadConfig().registries;
  }

  getAuths(): Record<string, string> {
    return this.loadConfig().auths;
  }
}

// Convenience function for quick access
export function loadScanConfig(): ScanConfig {
  return ScanConfigLoader.getInstance().loadConfig();
}
