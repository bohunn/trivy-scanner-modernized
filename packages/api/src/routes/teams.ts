import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import { TeamsService } from '../services/teamsService';
import { validateParams, validateBody, idParamSchema } from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import Joi from 'joi';

const router = Router();
const db = new ApiDatabase();
const teamsService = new TeamsService();

const testNotificationSchema = Joi.object({
  message: Joi.string().min(1).max(200).default('Test notification from Trivy Scanner API')
});

router.post('/test',
  validateBody(testNotificationSchema),
  asyncHandler(async (req: any, res: any) => {
    const testPayload = {
      title: '🧪 Test Notification',
      summary: req.body.message,
      sections: [
        {
          activityTitle: 'API Test',
          facts: [
            {
              name: 'Status',
              value: 'Teams integration working'
            },
            {
              name: 'Timestamp',
              value: new Date().toISOString()
            }
          ]
        }
      ]
    };

    try {
      const messageId = await teamsService.sendEscalationNotification(
        { id: 0, vulnerability_id: 0, escalation_level: 1, escalated_at: new Date(), status: 'pending' },
        { id: 0, cve_id: 'TEST-001', package_name: 'test-package', severity: 'LOW', scanner_type: 'test', first_detected: new Date(), last_seen: new Date() }
      );

      res.json({
        message: 'Test notification sent successfully',
        teams_message_id: messageId
      });
    } catch (error) {
      res.status(500).json({
        error: 'Failed to send test notification',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  })
);

router.post('/notify/vulnerability/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const vulnerability = await db.getVulnerabilityById(parseInt(req.params.id));

    if (!vulnerability) {
      throw new NotFoundError('Vulnerability not found');
    }

    try {
      const messageId = await teamsService.sendVulnerabilityAlert(
        vulnerability,
        vulnerability.workloads.length
      );

      res.json({
        message: 'Vulnerability alert sent successfully',
        teams_message_id: messageId
      });
    } catch (error) {
      res.status(500).json({
        error: 'Failed to send vulnerability alert',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  })
);

export default router;