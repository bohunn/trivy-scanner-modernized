/**
 * Centralized API services exports
 * All API operations are organized into logical service modules
 */

export { apiClient } from './client';
export { vulnerabilityService } from './vulnerabilities.service';
export { triageService } from './triage.service';
export { escalationService } from './escalation.service';
export { dashboardService } from './dashboard.service';
export { scanService } from './scan.service';
export { reportService } from './report.service';

// Re-export all services as a single object for convenience
export const apiServices = {
  vulnerability: () => import('./vulnerabilities.service').then(m => m.vulnerabilityService),
  triage: () => import('./triage.service').then(m => m.triageService),
  escalation: () => import('./escalation.service').then(m => m.escalationService),
  dashboard: () => import('./dashboard.service').then(m => m.dashboardService),
  scan: () => import('./scan.service').then(m => m.scanService),
  report: () => import('./report.service').then(m => m.reportService),
} as const;