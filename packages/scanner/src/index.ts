import * as dotenv from 'dotenv';
import * as fs from 'fs';
import YAML from 'yaml';
import { ScanService } from './services/scanService';
import { SchedulerService } from './services/schedulerService';
import { ScanConfig } from './types';
import logger from './utils/logger';

// Load environment variables
dotenv.config();

class TrivyScannerApp {
  private scanService: ScanService;
  private schedulerService: SchedulerService | null = null;

  constructor() {
    this.scanService = new ScanService();
  }

  async start(): Promise<void> {
    try {
      logger.info('Starting Trivy Scanner Service...');

      // Load configuration
      const config = await this.loadConfiguration();

      // Initialize scheduler
      this.schedulerService = new SchedulerService(this.scanService, config);

      // Start scheduled scanning
      this.schedulerService.start();

      // Setup graceful shutdown
      this.setupGracefulShutdown();

      logger.info('Trivy Scanner Service started successfully');

    } catch (error) {
      logger.error('Failed to start Trivy Scanner Service:', error);
      process.exit(1);
    }
  }

  private async loadConfiguration(): Promise<ScanConfig> {
    const scanConfigPath = process.env.SCAN_CONFIG || '/scan_config.yaml';
    const registryPasswordsPath = process.env.REGISTRY_PASSWORDS || '/registry_passwords.yaml';

    logger.info(`Loading scan config from: ${scanConfigPath}`);
    logger.info(`Loading registry passwords from: ${registryPasswordsPath}`);

    try {
      // Load main configuration
      if (!fs.existsSync(scanConfigPath)) {
        throw new Error(`Scan config file not found: ${scanConfigPath}`);
      }

      const configContent = fs.readFileSync(scanConfigPath, 'utf8');
      const config = YAML.parse(configContent) as ScanConfig;

      // Load registry passwords
      if (!fs.existsSync(registryPasswordsPath)) {
        logger.warn(`Registry passwords file not found: ${registryPasswordsPath}. Proceeding without registry authentication.`);
        config.auths = {};
      } else {
        const authsContent = fs.readFileSync(registryPasswordsPath, 'utf8');
        config.auths = YAML.parse(authsContent) || {};
      }

      // Validate configuration
      this.validateConfiguration(config);

      logger.info(`Configuration loaded successfully. Namespaces: ${Object.keys(config.namespaces).join(', ')}`);
      logger.info(`Registries: ${Object.keys(config.registries).join(', ')}`);

      return config;

    } catch (error) {
      logger.error('Failed to load configuration:', error);
      throw error;
    }
  }

  private validateConfiguration(config: ScanConfig): void {
    if (!config.namespaces || Object.keys(config.namespaces).length === 0) {
      throw new Error('No namespaces configured for scanning');
    }

    if (!config.registries) {
      config.registries = {};
      logger.warn('No registries configured');
    }

    if (!config.auths) {
      config.auths = {};
      logger.warn('No registry authentication configured');
    }

    // Validate namespace format
    for (const [key, value] of Object.entries(config.namespaces)) {
      if (!value || typeof value !== 'string') {
        throw new Error(`Invalid namespace configuration for ${key}: ${value}`);
      }
    }

    logger.info('Configuration validation passed');
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Starting graceful shutdown...`);

      try {
        // Stop scheduler
        if (this.schedulerService) {
          this.schedulerService.stop();
        }

        // Close database connections
        await this.scanService.cleanup();

        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown:', error);
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Handle uncaught exceptions and unhandled rejections
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });
  }

  async triggerManualScan(): Promise<void> {
    if (this.schedulerService) {
      await this.schedulerService.triggerManualScan('Manual');
    } else {
      throw new Error('Scheduler service not initialized');
    }
  }
}

// Start the application
const app = new TrivyScannerApp();
app.start().catch((error) => {
  logger.error('Failed to start application:', error);
  process.exit(1);
});

// Export for testing
export { TrivyScannerApp };