import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import logger from './logger';

export class MigrationService {
  static async runMigrations(): Promise<void> {
    const pool = new Pool({
      connectionString: this.buildDatabaseUrl()
    });

    try {
      logger.info('Starting database initialization...');

      // Read the init.sql file
      const initSqlPath = path.join(process.cwd(), 'docker/postgres/init.sql');

      if (!fs.existsSync(initSqlPath)) {
        logger.error(`Init SQL file not found at: ${initSqlPath}`);
        logger.info('Skipping database initialization - assuming database is already set up');
        return;
      }

      const initSql = fs.readFileSync(initSqlPath, 'utf8');

      // Execute the init.sql file
      await pool.query(initSql);

      logger.info('Database initialization completed successfully');
    } catch (error: any) {
      // Check if it's just a "table already exists" error
      if (error.message.includes('already exists')) {
        logger.info('Database tables already exist, skipping initialization');
        return;
      }

      logger.error('Database initialization failed:', {
        error: error.message,
        code: error.code
      });
      throw new Error(`Database initialization failed: ${error.message}`);
    } finally {
      await pool.end();
    }
  }

  static async checkMigrationStatus(): Promise<boolean> {
    const pool = new Pool({
      connectionString: this.buildDatabaseUrl()
    });

    try {
      // Check if the main tables exist
      const result = await pool.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name IN ('scans', 'vulnerabilities', 'workloads');
      `);

      const hasRequiredTables = result.rows.length === 3;

      if (hasRequiredTables) {
        logger.info('Database schema is ready');
      } else {
        logger.warn('Database schema needs initialization');
      }

      return hasRequiredTables;
    } catch (error: any) {
      logger.error('Failed to check database status:', error.message);
      return false;
    } finally {
      await pool.end();
    }
  }

  private static buildDatabaseUrl(): string {
    // Use DATABASE_URL if available (common in cloud environments)
    if (process.env.DATABASE_URL) {
      return process.env.DATABASE_URL;
    }

    // Fallback to individual environment variables
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '5432';
    const database = process.env.DB_NAME || 'trivy_scanner';
    const username = process.env.DB_USER || 'postgres';
    const password = process.env.DB_PASSWORD || 'postgres';

    return `postgres://${username}:${password}@${host}:${port}/${database}`;
  }
}