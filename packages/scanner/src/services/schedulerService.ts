import * as cron from 'node-cron';
import { ScanService } from './scanService';
import { ScanConfig } from '../types';
import logger from '../utils/logger';

export class SchedulerService {
  private scanService: ScanService;
  private config: ScanConfig;
  private scheduledTask: cron.ScheduledTask | null = null;

  constructor(scanService: ScanService, config: ScanConfig) {
    this.scanService = scanService;
    this.config = config;
  }

  start(): void {
    const schedule = process.env.SCHEDULE || '0 0 * * * *'; // Default: every hour
    logger.info(`Starting scheduler with cron pattern: ${schedule}`);

    // Validate cron pattern
    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron pattern: ${schedule}`);
    }

    this.scheduledTask = cron.schedule(schedule, async () => {
      try {
        logger.info('Executing scheduled scan...');
        await this.scanService.performScan('Scheduled', this.config);
      } catch (error) {
        logger.error('Scheduled scan failed:', error);
      }
    }, {
      timezone: process.env.TIMEZONE || 'Europe/Zurich'
    });

    // Start the scheduled task
    this.scheduledTask.start();
    logger.info('Scheduler started successfully');

    // Perform initial scan
    this.performInitialScan();
  }

  stop(): void {
    if (this.scheduledTask) {
      this.scheduledTask.stop();
      this.scheduledTask = null;
      logger.info('Scheduler stopped');
    }
  }

  async triggerManualScan(label: string = 'Manual'): Promise<void> {
    try {
      logger.info(`Triggering manual scan: ${label}`);
      await this.scanService.performScan(label, this.config);
    } catch (error) {
      logger.error('Manual scan failed:', error);
      throw error;
    }
  }

  private async performInitialScan(): Promise<void> {
    try {
      logger.info('Performing initial scan...');
      await this.scanService.performScan('Initial', this.config);
    } catch (error) {
      logger.error('Initial scan failed:', error);
    }
  }

  updateConfig(newConfig: ScanConfig): void {
    this.config = newConfig;
    logger.info('Scanner configuration updated');
  }

  getScheduleInfo(): { schedule: string; timezone: string; isRunning: boolean } {
    return {
      schedule: process.env.SCHEDULE || '0 0 * * * *',
      timezone: process.env.TIMEZONE || 'Europe/Zurich',
      isRunning: this.scheduledTask ? (this.scheduledTask as any).running || false : false
    };
  }
}