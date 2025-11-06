import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import logger from './logger';

export class MigrationService {
  static async runMigrations(): Promise<void> {
    const connectionString = this.buildDatabaseUrl();
    logger.info('Attempting database connection with URL pattern:', connectionString.replace(/:[^@]+@/, ':****@'));

    const pool = new Pool({
      connectionString,
      connectionTimeoutMillis: 5000
    });

    try {
      logger.info('Step 1: Starting database initialization...');

      // Test database connection first
      logger.info('Step 2: Testing database connection...');
      try {
        const testResult = await pool.query('SELECT NOW()');
        logger.info('Step 3: Database connection successful, server time:', testResult.rows[0].now);
      } catch (connError: any) {
        logger.error('Step 3: Database connection FAILED:', {
          message: connError.message,
          code: connError.code,
          host: connError.hostname || 'unknown'
        });
        throw new Error(`Cannot connect to database: ${connError.message}`);
      }

      // Read the init.sql file
      logger.info('Step 4: Looking for init.sql file...');
      const initSqlPath = path.join(process.cwd(), 'docker/postgres/init.sql');
      logger.info('Step 5: Checking path:', initSqlPath);

      if (!fs.existsSync(initSqlPath)) {
        logger.error(`Step 6: Init SQL file not found at: ${initSqlPath}`);
        logger.info('Step 7: Listing current directory contents:');
        const cwd = process.cwd();
        logger.info('Current working directory:', cwd);
        try {
          const files = fs.readdirSync(cwd);
          logger.info('Files in CWD:', files);
        } catch (e) {
          logger.error('Could not list directory contents');
        }
        logger.info('Step 8: Skipping database initialization - assuming database is already set up');
        return;
      }

      logger.info('Step 6: Reading init.sql file...');
      const initSql = fs.readFileSync(initSqlPath, 'utf8');
      logger.info('Step 7: Init.sql file read successfully, size:', initSql.length, 'bytes');

      // Execute the init.sql file
      logger.info('Step 8: Executing init.sql...');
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
      logger.info('Using DATABASE_URL environment variable');
      return process.env.DATABASE_URL;
    }

    // Fallback to individual environment variables
    const host = process.env.DB_HOST || 'localhost';
    const port = process.env.DB_PORT || '5432';
    const database = process.env.DB_NAME || 'trivy_scanner';
    const username = process.env.DB_USER || 'postgres';
    const password = process.env.DB_PASSWORD || 'postgres';

    logger.info('Building database URL from individual env vars:', {
      host,
      port,
      database,
      username,
      passwordSet: !!process.env.DB_PASSWORD
    });

    return `postgres://${username}:${password}@${host}:${port}/${database}`;
  }
}