import app from './app';
import { getDatabasePool, closeDatabase } from './repositories';
import logger from './utils/logger';

const PORT = process.env.PORT || 3001;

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

    // Test database connection
    const pool = getDatabasePool();
    const client = await pool.connect();
    client.release();

    const server = app.listen(PORT, () => {
      logger.info(`API server running on port ${PORT}`);
      logger.info(`Health check: http://localhost:${PORT}/health`);
    });

    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully`);

      server.close(async () => {
        try {
          await closeDatabase();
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