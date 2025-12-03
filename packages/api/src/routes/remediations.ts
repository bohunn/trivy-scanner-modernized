import { Router } from 'express';
import Joi from 'joi';
import { remediationRepository } from '../repositories';
import {
  idParamSchema,
  validateBody,
  validateParams,
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import { getAuthorName } from '../middleware/userContext';

const router = Router();

// Validation schemas
const vulnerabilityIdParamSchema = Joi.object({
  vulnerabilityId: Joi.number().integer().min(1).required(),
});

const updateRemediationSchema = Joi.object({
  status: Joi.string().valid('planned', 'in_progress', 'completed', 'abandoned'),
  assigned_to: Joi.string().max(255).allow(null, ''),
  target_date: Joi.string().isoDate().allow(null),
  priority: Joi.string().valid('critical', 'high', 'medium', 'low'),
  notes: Joi.string().max(2000).allow(null, ''),
  completion_method: Joi.string().valid('auto_resolved', 'manual', 'version_upgrade'),
  completed_by: Joi.string().max(255).allow(null, ''),
}).min(1);

const addCommentSchema = Joi.object({
  author: Joi.string().max(255).optional(), // Optional - auto-populated from user context
  comment: Joi.string().min(1).max(2000).required(),
});

/**
 * GET /remediations/vulnerability/:vulnerabilityId
 * Get all remediations for a vulnerability (history view)
 */
router.get(
  '/vulnerability/:vulnerabilityId',
  validateParams(vulnerabilityIdParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const vulnerabilityId = parseInt(req.params.vulnerabilityId);
    const remediations = await remediationRepository.getRemediationsWithDetailsByVulnerability(vulnerabilityId);
    res.json(remediations);
  })
);

/**
 * GET /remediations/:id
 * Get a single remediation by ID
 */
router.get(
  '/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const id = parseInt(req.params.id);
    const remediation = await remediationRepository.getRemediationById(id);

    if (!remediation) {
      throw new NotFoundError('Remediation not found');
    }

    // Load comments
    const comments = await remediationRepository.getCommentsByRemediationId(id);

    res.json({ ...remediation, comments });
  })
);

/**
 * PATCH /remediations/:id
 * Update a remediation (status, assignee, target_date, etc.)
 */
router.patch(
  '/:id',
  validateParams(idParamSchema),
  validateBody(updateRemediationSchema),
  asyncHandler(async (req: any, res: any) => {
    const id = parseInt(req.params.id);

    // Check remediation exists
    const existing = await remediationRepository.getRemediationById(id);
    if (!existing) {
      throw new NotFoundError('Remediation not found');
    }

    // Track what changed for comment
    const changes: string[] = [];
    if (req.body.status && req.body.status !== existing.status) {
      changes.push(`Status changed from "${existing.status}" to "${req.body.status}"`);
    }
    if (req.body.assigned_to !== undefined && req.body.assigned_to !== existing.assigned_to) {
      changes.push(`Assigned to changed to "${req.body.assigned_to || 'unassigned'}"`);
    }
    if (req.body.target_date !== undefined && req.body.target_date !== existing.target_date) {
      changes.push(`Target date changed to "${req.body.target_date || 'none'}"`);
    }
    if (req.body.priority && req.body.priority !== existing.priority) {
      changes.push(`Priority changed to "${req.body.priority}"`);
    }

    const success = await remediationRepository.updateRemediation(id, req.body);

    if (!success) {
      throw new NotFoundError('Remediation not found or no changes made');
    }

    // Add system comment about the update if there were changes
    if (changes.length > 0) {
      const author = getAuthorName(req, req.body.completed_by || 'system');
      await remediationRepository.addComment(id, author, changes.join('. '));
    }

    const updated = await remediationRepository.getRemediationById(id);
    res.json(updated);
  })
);

/**
 * POST /remediations/:id/comments
 * Add a comment to a remediation
 */
router.post(
  '/:id/comments',
  validateParams(idParamSchema),
  validateBody(addCommentSchema),
  asyncHandler(async (req: any, res: any) => {
    const id = parseInt(req.params.id);

    // Check remediation exists
    const existing = await remediationRepository.getRemediationById(id);
    if (!existing) {
      throw new NotFoundError('Remediation not found');
    }

    const comment = await remediationRepository.addComment(
      id,
      getAuthorName(req, req.body.author),
      req.body.comment
    );

    res.status(201).json(comment);
  })
);

/**
 * GET /remediations/:id/comments
 * Get all comments for a remediation
 */
router.get(
  '/:id/comments',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const id = parseInt(req.params.id);

    // Check remediation exists
    const existing = await remediationRepository.getRemediationById(id);
    if (!existing) {
      throw new NotFoundError('Remediation not found');
    }

    const comments = await remediationRepository.getCommentsByRemediationId(id);
    res.json(comments);
  })
);

/**
 * GET /remediations/statistics
 * Get remediation statistics
 */
router.get(
  '/statistics',
  asyncHandler(async (_req: any, res: any) => {
    const stats = await remediationRepository.getRemediationStatistics();
    res.json(stats);
  })
);

/**
 * GET /remediations/overdue
 * Get overdue remediations
 */
router.get(
  '/overdue',
  asyncHandler(async (_req: any, res: any) => {
    const remediations = await remediationRepository.getOverdueRemediations();
    res.json(remediations);
  })
);

export default router;
