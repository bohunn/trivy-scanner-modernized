import { execSync } from 'child_process';
import logger from './logger';

export class MigrationService {
  static async runMigrations(): Promise<void> {
    try {
      logger.info('Starting database migrations...');

      // Set environment variables for node-pg-migrate
      const env = {
        ...process.env,
        DATABASE_URL: this.buildDatabaseUrl()
      };

      const result = execSync('npx node-pg-migrate up -m migrations', {
        cwd: process.cwd(),
        encoding: 'utf8',
        env,
        stdio: 'pipe'
      });

      logger.info('Database migrations completed successfully');
      logger.debug('Migration output:', result);
    } catch (error: any) {
      logger.error('Database migration failed:', {
        error: error.message,
        stdout: error.stdout,
        stderr: error.stderr
      });
      throw new Error(`Migration failed: ${error.message}`);
    }
  }

  static async checkMigrationStatus(): Promise<boolean> {
    try {
      const env = {
        ...process.env,
        DATABASE_URL: this.buildDatabaseUrl()
      };

      // Use dry-run to check if there are pending migrations
      const result = execSync('npx node-pg-migrate up -m migrations --dry-run', {
        cwd: process.cwd(),
        encoding: 'utf8',
        env,
        stdio: 'pipe'
      });

      // If no migrations to run, output will be empty or contain "No migrations"
      const hasPendingMigrations = result.trim().length > 0 && !result.includes('No migrations');

      if (hasPendingMigrations) {
        logger.warn('Pending database migrations detected');
      } else {
        logger.info('Database schema is up to date');
      }

      return !hasPendingMigrations;
    } catch (error: any) {
      logger.error('Failed to check migration status:', error.message);
      return false;
    }
  }

  private static buildDatabaseUrl(): string {
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '5432';
    const database = process.env.DB_NAME || 'trivy_scanner';
    const username = process.env.DB_USER || 'postgres';
    const password = process.env.DB_PASSWORD || 'postgres';

    return `postgres://${username}:${password}@${host}:${port}/${database}`;
  }
}