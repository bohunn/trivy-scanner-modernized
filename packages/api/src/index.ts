import app from './app';
import { ApiDatabase } from './models/database';
import { MigrationService } from './utils/migrations';
import logger from './utils/logger';

const PORT = process.env.PORT || 3001;
const db = new ApiDatabase();

async function startServer() {
  try {
    // Run database migrations first
    await MigrationService.runMigrations();

    const client = await db.getClient();
    client.release();
    logger.info('Database connection established');

    const server = app.listen(PORT, () => {
      logger.info(`API server running on port ${PORT}`);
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