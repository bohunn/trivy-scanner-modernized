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
          auths: this.loadRegistryAuth(yamlConfig.registries || {})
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

    // Load passwords from environment variables
    const envMappings = {
      'registry.gitlab.com': 'REGISTRY_GITLAB_AUTH',
      'your-private-registry.com': 'REGISTRY_PRIVATE_AUTH',
      'gcr.io': 'REGISTRY_GCR_AUTH',
      'docker.io': 'REGISTRY_DOCKER_AUTH'
    };

    for (const [registry, envVar] of Object.entries(envMappings)) {
      if (registries[registry] && process.env[envVar]) {
        auths[registry] = process.env[envVar] as string;
        logger.info(`Loaded auth for registry: ${registry}`);
      }
    }

    return auths;
  }

  private loadFromEnvironment(): ScanConfig {
    // Fallback configuration from environment variables
    return {
      namespaces: {
        default: process.env.DEFAULT_NAMESPACE || 'default'
      },
      registries: {},
      auths: {}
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