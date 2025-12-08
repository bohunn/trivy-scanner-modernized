/**
 * Trivy CLI configuration
 */

import * as path from 'path';
import { validateBinaryPath, validatePath, validateRegistry } from '../validators';

export interface TrivyConfig {
  binaryPath: string;
  scanDir: string;
  cacheDir: string;
  dbRepo: string;
  javaDbRepo: string;
}

const DEFAULT_DB_REPO = 'ghcr.io/aquasecurity/trivy-db';
const DEFAULT_JAVA_DB_REPO = 'ghcr.io/aquasecurity/trivy-java-db';

/**
 * Loads Trivy configuration from environment variables
 * Validates all paths and registry URLs
 */
export function loadTrivyConfig(): TrivyConfig {
  return {
    binaryPath: validateBinaryPath(process.env.TRIVY || 'trivy'),
    scanDir: path.resolve(validatePath(process.env.SCANDIR || '/tmp/trivy/scans')),
    cacheDir: path.resolve(validatePath(process.env.CACHEDIR || '/tmp/trivy/cache')),
    dbRepo: validateRegistry(process.env.DB_REPO || DEFAULT_DB_REPO),
    javaDbRepo: validateRegistry(process.env.JAVA_DB_REPO || DEFAULT_JAVA_DB_REPO),
  };
}

/**
 * Default Trivy scan options
 */
export interface TrivyScanOptions {
  scanners: string;
  report: string;
  format: string;
  severity: string;
  timeout: string;
}

export function getDefaultScanOptions(): TrivyScanOptions {
  return {
    scanners: 'vuln',
    report: 'all',
    format: 'json',
    severity: 'CRITICAL,HIGH',
    timeout: '30m',
  };
}
