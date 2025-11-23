/**
 * Central export point for all repositories and services
 * This provides a clean interface for the rest of the application
 */

import { Pool } from 'pg';
import { BaseRepository } from './BaseRepository';
import { VulnerabilityRepository } from './VulnerabilityRepository';
import { CommentRepository } from './CommentRepository';
import { ScanRepository } from './ScanRepository';
import { TriageRepository } from './TriageRepository';
import { RemediationRepository } from './RemediationRepository';
import { EscalationRepository } from './EscalationRepository';
import { MetricsService } from '../services/MetricsService';
import { ScanIngestionService } from '../services/ScanIngestionService';

// Create a shared pool instance
const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://trivy:trivy_dev_pass@localhost:5432/trivy_scanner',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Create singleton instances of repositories
export const vulnerabilityRepository = new VulnerabilityRepository(pool);
export const commentRepository = new CommentRepository(pool);
export const scanRepository = new ScanRepository(pool);
export const triageRepository = new TriageRepository(pool);
export const remediationRepository = new RemediationRepository(pool);
export const escalationRepository = new EscalationRepository(pool);
export const metricsService = new MetricsService(pool);
export const scanIngestionService = new ScanIngestionService(pool);

// Export types
export {
  BaseRepository,
  VulnerabilityRepository,
  CommentRepository,
  ScanRepository,
  TriageRepository,
  RemediationRepository,
  EscalationRepository,
  MetricsService,
  ScanIngestionService
};

// Database management functions
export async function closeDatabase(): Promise<void> {
  await pool.end();
}

export function getDatabasePool(): Pool {
  return pool;
}