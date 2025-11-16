import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'trivy-api' },
  transports: [
    // Always add console transport for Docker containers
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  ],
});

// Add file transports only if logs directory is writable
const logsDir = process.env.LOGS_DIR || '/tmp/logs';
try {
  // Try to create logs directory if it doesn't exist
  const fs = require('fs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  // Add file transports if logs directory is accessible
  logger.add(
    new winston.transports.File({
      filename: `${logsDir}/error.log`,
      level: 'error',
    })
  );
  logger.add(
    new winston.transports.File({
      filename: `${logsDir}/combined.log`,
    })
  );
} catch (error) {
  // If logs directory can't be created, just use console logging
  logger.warn(
    'Could not create logs directory, using console logging only:',
    error instanceof Error ? error.message : String(error)
  );
}

export default logger;
