import * as dotenv from 'dotenv';
import { ScanService } from './services/scanService';
import { SchedulerService } from './services/schedulerService';
import { ConfigService } from './services/configService';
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

      // Load and validate configuration
      const configService = ConfigService.getInstance();
      const config = configService.loadConfig();

      logger.info(`Configuration loaded. Namespaces: ${Object.keys(config.namespaces).join(', ') || 'none'}`);
      logger.info(`Registries: ${Object.keys(config.registries).join(', ') || 'none'}`);

      // Initialize scheduler
      this.schedulerService = new SchedulerService(this.scanService);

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