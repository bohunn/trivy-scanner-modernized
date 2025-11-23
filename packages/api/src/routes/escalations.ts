import { Router } from 'express';
import { escalationRepository } from '../repositories';
import {
  escalationSchema,
  idParamSchema,
  validateBody,
  validateParams,
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req: any, res: any) => {
    const escalations = await escalationRepository.getEscalations();
    res.json(escalations);
  })
);

router.post(
  '/',
  validateBody(escalationSchema),
  asyncHandler(async (req: any, res: any) => {
    const escalationData = {
      vulnerability_id: req.body.vulnerability_id,
      escalation_level: req.body.escalation_level,
      escalated_by: req.body.escalated_by,
      reason: req.body.reason,
      status: 'pending' as const,
    };

    const escalationId = await escalationRepository.createEscalation(escalationData);
    res.status(201).json({ id: escalationId, message: 'Escalation created successfully' });
  })
);

router.patch(
  '/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const updates: any = {};

    if (req.body.status) {
      if (!['pending', 'acknowledged', 'resolved'].includes(req.body.status)) {
        return res.status(400).json({ error: 'Invalid status value' });
      }
      updates.status = req.body.status;
    }

    if (req.body.ms_teams_message_id) {
      updates.ms_teams_message_id = req.body.ms_teams_message_id;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const success = await escalationRepository.updateEscalation(parseInt(req.params.id), updates);

    if (!success) {
      throw new NotFoundError('Escalation not found');
    }

    res.json({ message: 'Escalation updated successfully' });
  })
);

export default router;