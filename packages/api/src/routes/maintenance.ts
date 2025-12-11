import { Router, Request, Response } from 'express';
import { DataMaintenanceService } from '../services/DataMaintenanceService';

const router = Router();

/**
 * GET /api/v1/maintenance/orphaned-data
 * Check for orphaned vulnerability data
 */
router.get('/orphaned-data', async (_req: Request, res: Response) => {
  try {
    const service = new DataMaintenanceService();
    const result = await service.findOrphanedData();
    res.json(result);
  } catch (error) {
    console.error('Error checking orphaned data:', error);
    res.status(500).json({ error: 'Failed to check orphaned data' });
  }
});

/**
 * POST /api/v1/maintenance/cleanup
 * Run data cleanup
 * Query params:
 *   - dryRun: boolean (default: true)
 */
router.post('/cleanup', async (req: Request, res: Response) => {
  try {
    const dryRun = req.query.dryRun !== 'false';
    const service = new DataMaintenanceService();
    const result = await service.runFullCleanup(dryRun);
    res.json({
      dryRun,
      ...result
    });
  } catch (error) {
    console.error('Error running cleanup:', error);
    res.status(500).json({ error: 'Failed to run cleanup' });
  }
});

/**
 * POST /api/v1/maintenance/cleanup/instances
 * Clean up orphaned vulnerability instances only
 */
router.post('/cleanup/instances', async (req: Request, res: Response) => {
  try {
    const dryRun = req.query.dryRun !== 'false';
    const service = new DataMaintenanceService();
    const result = await service.cleanupOrphanedInstances(dryRun);
    res.json(result);
  } catch (error) {
    console.error('Error cleaning up instances:', error);
    res.status(500).json({ error: 'Failed to clean up instances' });
  }
});

/**
 * POST /api/v1/maintenance/cleanup/vulnerabilities
 * Clean up orphaned vulnerabilities only
 */
router.post('/cleanup/vulnerabilities', async (req: Request, res: Response) => {
  try {
    const dryRun = req.query.dryRun !== 'false';
    const service = new DataMaintenanceService();
    const result = await service.cleanupOrphanedVulnerabilities(dryRun);
    res.json(result);
  } catch (error) {
    console.error('Error cleaning up vulnerabilities:', error);
    res.status(500).json({ error: 'Failed to clean up vulnerabilities' });
  }
});

export default router;
