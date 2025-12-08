/**
 * File system utilities
 */

import * as fs from 'fs';
import * as path from 'path';
import logger from './logger';

/**
 * Creates a directory if it doesn't exist
 * Falls back to a simpler path if the original fails
 */
export function ensureDirectory(dir: string): void {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
      logger.info(`Created directory: ${dir}`);
    }
  } catch (error) {
    logger.warn(
      `Could not create directory ${dir}, will try fallback:`,
      error instanceof Error ? error.message : String(error)
    );
    tryFallbackDirectory(dir);
  }
}

/**
 * Attempts to create a fallback directory when primary fails
 */
function tryFallbackDirectory(originalDir: string): void {
  const fallbackDir = originalDir.replace('/tmp/trivy', '/tmp');
  try {
    if (!fs.existsSync(fallbackDir)) {
      fs.mkdirSync(fallbackDir, { recursive: true, mode: 0o755 });
      logger.info(`Created fallback directory: ${fallbackDir}`);
    }
  } catch (fallbackError) {
    logger.error(
      `Could not create fallback directory ${fallbackDir}:`,
      fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
    );
  }
}

/**
 * Removes all JSON files from a directory
 */
export function cleanJsonFiles(dir: string): void {
  try {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (file.endsWith('.json')) {
        fs.unlinkSync(path.join(dir, file));
      }
    }
    logger.info(`Cleaned JSON files from: ${dir}`);
  } catch {
    logger.info(`No files to clean in: ${dir}`);
  }
}

/**
 * Reads and parses a JSON file
 */
export function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}
