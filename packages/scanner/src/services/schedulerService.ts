import * as cron from 'node-cron';
import { ScanService } from './scanService';
import logger from '../utils/logger';

export class SchedulerService {
  private scanService: ScanService;
  private scheduledTask: cron.ScheduledTask | null = null;

  constructor(scanService: ScanService) {
    this.scanService = scanService;
  }

  start(): void {
    const schedule = process.env.SCHEDULE || '0 0 * * * *'; // Default: every hour
    logger.info(`Starting scheduler with cron pattern: ${schedule}`);

    // Validate cron pattern
    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron pattern: ${schedule}`);
    }

    this.scheduledTask = cron.schedule(
      schedule,
      async () => {
        try {
          logger.info('Executing scheduled scan...');
          await this.scanService.performScheduledScan('Scheduled');
        } catch (error) {
          logger.error('Scheduled scan failed:', error);
        }
      },
      {
        timezone: process.env.TIMEZONE || 'Europe/Zurich',
      }
    );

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
      await this.scanService.performScheduledScan(label);
    } catch (error) {
      logger.error('Manual scan failed:', error);
      throw error;
    }
  }

  private async performInitialScan(): Promise<void> {
    try {
      logger.info('Performing initial scan...');
      await this.scanService.performScheduledScan('Initial');
    } catch (error) {
      logger.error('Initial scan failed:', error);
    }
  }

  getScheduleInfo(): { schedule: string; timezone: string; isRunning: boolean } {
    return {
      schedule: process.env.SCHEDULE || '0 0 * * * *',
      timezone: process.env.TIMEZONE || 'Europe/Zurich',
      isRunning: this.scheduledTask ? (this.scheduledTask as any).running || false : false,
    };
  }
}
