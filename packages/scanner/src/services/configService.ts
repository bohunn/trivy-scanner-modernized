import * as fs from 'fs';
import * as yaml from 'yaml';
import { ScanConfig } from '../types';
import logger from '../utils/logger';

export class ConfigService {
  private static instance: ConfigService;
  private config: ScanConfig | null = null;

  private constructor() {}

  static getInstance(): ConfigService {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService();
    }
    return ConfigService.instance;
  }

  loadConfig(): ScanConfig {
    if (this.config) {
      return this.config;
    }

    const configPath = process.env.SCANNER_CONFIG_PATH || '/app/config/config.yaml';

    try {
      if (fs.existsSync(configPath)) {
        const configFile = fs.readFileSync(configPath, 'utf8');
        const yamlConfig = yaml.parse(configFile);

        this.config = {
          namespaces: yamlConfig.namespaces || {},
          registries: yamlConfig.registries || {},
          auths: this.loadRegistryAuth(yamlConfig.registries || {}),
        };

        logger.info('Loaded scanner configuration from file');
      } else {
        // Fallback to environment-based configuration
        this.config = this.loadFromEnvironment();
        logger.info('Loaded scanner configuration from environment variables');
      }
    } catch (error) {
      logger.error('Failed to load configuration:', error);
      this.config = this.loadFromEnvironment();
    }

    return this.config;
  }

  private loadRegistryAuth(registries: { [key: string]: string }): { [key: string]: string } {
    const auths: { [key: string]: string } = {};

    // Load passwords from environment variables dynamically
    // Look for environment variables in format: REGISTRY_AUTH_<base64_encoded_registry_name>
    // Or fallback to direct registry name lookup
    for (const registry of Object.keys(registries)) {
      const authValue = this.getRegistryAuthFromEnv(registry);
      if (authValue) {
        auths[registry] = authValue;
        logger.info(`Loaded auth for registry: ${registry}`);
      } else {
        logger.warn(`No authentication found for registry: ${registry}`);
      }
    }

    return auths;
  }

  private getRegistryAuthFromEnv(registry: string): string | undefined {
    // First try to read from mounted secret files
    const secretPath = process.env.REGISTRY_AUTH_PATH;
    if (secretPath && fs.existsSync(secretPath)) {
      const auth = this.getRegistryAuthFromFiles(registry, secretPath);
      if (auth) {
        return auth;
      }
    }

    // Fallback to environment variables with multiple patterns
    const patterns = [
      // Direct registry name (replacing dots and special chars with underscores)
      registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase(),
      // REGISTRY_AUTH_ prefix
      `REGISTRY_AUTH_${registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`,
      // Base64 encoded registry name
      `REGISTRY_${Buffer.from(registry)
        .toString('base64')
        .replace(/[^a-zA-Z0-9]/g, '_')
        .toUpperCase()}`,
    ];

    // Also check for direct registry name as env var
    patterns.push(registry);

    for (const pattern of patterns) {
      const value = process.env[pattern];
      if (value) {
        logger.debug(`Found auth for ${registry} using env pattern: ${pattern}`);
        return value;
      }
    }

    return undefined;
  }

  private getRegistryAuthFromFiles(registry: string, secretPath: string): string | undefined {
    // Try multiple file naming patterns for mounted secrets
    const patterns = [
      // Direct registry name
      registry,
      // Normalized registry name (replacing dots and special chars with underscores)
      registry.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase(),
      registry.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase(),
      // REGISTRY_AUTH_ prefix patterns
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

  private loadFromEnvironment(): ScanConfig {
    // Fallback configuration from environment variables
    return {
      namespaces: {
        default: process.env.DEFAULT_NAMESPACE || 'default',
      },
      registries: {},
      auths: {},
    };
  }

  getNamespaces(): { [key: string]: string } {
    return this.loadConfig().namespaces;
  }

  getRegistries(): { [key: string]: string } {
    return this.loadConfig().registries;
  }

  getAuths(): { [key: string]: string } {
    return this.loadConfig().auths;
  }
}
