import app from './app';
import { ApiDatabase } from './models/database';
import { MigrationService } from './utils/migrations';
import logger from './utils/logger';

const PORT = process.env.PORT || 3001;
const db = new ApiDatabase();

async function startServer() {
  try {
    logger.info('=== API STARTUP SEQUENCE STARTED ===');
    logger.info('Environment:', {
      NODE_ENV: process.env.NODE_ENV,
      PORT: PORT,
      DATABASE_URL: process.env.DATABASE_URL ? 'Set (hidden)' : 'Not set',
      DB_HOST: process.env.DB_HOST || 'Not set',
      DB_PORT: process.env.DB_PORT || 'Not set',
      DB_NAME: process.env.DB_NAME || 'Not set'
    });

    // Run database migrations first
    logger.info('STARTUP: Step 1 - Running database migrations...');
    await MigrationService.runMigrations();
    logger.info('STARTUP: Step 2 - Migrations completed');

    logger.info('STARTUP: Step 3 - Testing database connection from main...');
    const client = await db.getClient();
    client.release();
    logger.info('STARTUP: Step 4 - Database connection established');

    logger.info('STARTUP: Step 5 - Starting HTTP server...');
    const server = app.listen(PORT, () => {
      logger.info(`STARTUP: Step 6 - API server running on port ${PORT}`);
      logger.info(`Health check: http://localhost:${PORT}/health`);
    });

    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully`);

      server.close(async () => {
        try {
          await db.close();
          logger.info('Database connections closed');
        } catch (error) {
          logger.error('Error closing database:', error);
        }
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Forced shutdown');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();