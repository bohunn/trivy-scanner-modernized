import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import {
  validateParams,
  validateBody,
  validateQuery,
  idParamSchema,
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import Joi from 'joi';

const router = Router();
const db = new ApiDatabase();

// Validation schemas
const triageReportQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(90).default(7),
  namespace: Joi.string().optional(),
});

export const triageSessionSchema = Joi.object({
  session_date: Joi.date().required(),
  status: Joi.string().valid('PREPARING', 'ACTIVE', 'COMPLETED', 'CANCELLED').optional(),
  attendees: Joi.array().items(Joi.string()).optional(),
  notes: Joi.string().allow('').optional(),
  prep_lead: Joi.string().allow('').optional(),
  prep_notes: Joi.string().allow('').optional(),
});

const triageDecisionSchema = Joi.object({
  session_id: Joi.number().integer().required(),
  vulnerability_id: Joi.number().integer().required(),
  decision: Joi.string().valid('accept_risk', 'escalate', 'remediate', 'false_positive').required(),
  assigned_to: Joi.string().allow('').max(100).optional(),
  target_date: Joi.date().optional(),
  notes: Joi.string().allow('').optional(),
});

export const triagePreparationSchema = Joi.object({
  session_id: Joi.number().integer().required(),
  vulnerability_id: Joi.number().integer().required(),
  prep_status: Joi.string()
    .valid('pending', 'reviewed', 'flagged', 'bulk_candidate', 'needs_discussion')
    .optional(),
  prep_notes: Joi.string().allow('').optional(),
  preliminary_decision: Joi.string()
    .valid('accept_risk', 'escalate', 'remediate', 'false_positive')
    .optional(),
  priority_flag: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  prep_by: Joi.string().required(),
});

export const triageBulkPlanSchema = Joi.object({
  session_id: Joi.number().integer().required(),
  name: Joi.string().required(),
  description: Joi.string().allow('').optional(),
  filters: Joi.object({
    severity: Joi.array().items(Joi.string()).optional(),
    namespace: Joi.array().items(Joi.string()).optional(),
    scanner_type: Joi.array().items(Joi.string()).optional(),
    package_name: Joi.array().items(Joi.string()).optional(),
  }).required(),
  action: Joi.string().valid('accept_risk', 'escalate', 'remediate', 'false_positive').required(),
  metadata: Joi.object({
    reason: Joi.string().allow('').optional(),
    assigned_to: Joi.string().allow('').optional(),
    target_date: Joi.date().optional(),
  }).optional(),
});

// Generate triage report data
router.get(
  '/report',
  validateQuery(triageReportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const days = parseInt(req.query.days as string) || 7;
    const namespace = req.query.namespace as string;

    const report = await db.getTriageReport(days, namespace);
    res.json(report);
  })
);

// Get all triage sessions
router.get(
  '/sessions',
  asyncHandler(async (req: any, res: any) => {
    const sessions = await db.getTriageSessions();
    res.json(sessions);
  })
);

// Get specific triage session with decisions
router.get(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const session = await db.getTriageSessionById(sessionId);

    if (!session) {
      throw new NotFoundError('Triage session not found');
    }

    res.json(session);
  })
);

// Create new triage session
router.post(
  '/sessions',
  validateBody(triageSessionSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionData = {
      session_date: req.body.session_date,
      attendees: req.body.attendees || [],
      notes: req.body.notes,
      prep_lead: req.body.prep_lead,
      prep_notes: req.body.prep_notes,
    };

    const sessionId = await db.createTriageSession(sessionData);
    res.status(201).json({ id: sessionId, message: 'Triage session created successfully' });
  })
);

// Update triage session
router.patch(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const updates: any = {};

    if (req.body.status && ['active', 'completed', 'cancelled'].includes(req.body.status)) {
      updates.status = req.body.status;
    }

    if (req.body.attendees) {
      updates.attendees = req.body.attendees;
    }

    if (req.body.notes !== undefined) {
      updates.notes = req.body.notes;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const success = await db.updateTriageSession(sessionId, updates);

    if (!success) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Triage session updated successfully' });
  })
);

// Complete triage session
router.post(
  '/sessions/:id/complete',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const result = await db.completeTriageSession(sessionId);
    res.json({
      message: 'Triage session completed successfully',
      ...result,
    });
  })
);

// Add decision to triage session
router.post(
  '/decisions',
  validateBody(triageDecisionSchema),
  asyncHandler(async (req: any, res: any) => {
    const decisionData = {
      session_id: req.body.session_id,
      vulnerability_id: req.body.vulnerability_id,
      decision: req.body.decision,
      assigned_to: req.body.assigned_to,
      target_date: req.body.target_date,
      notes: req.body.notes,
    };

    const decisionId = await db.createTriageDecision(decisionData);
    res.status(201).json({ id: decisionId, message: 'Triage decision recorded successfully' });
  })
);

// Preparation phase endpoints
router.get(
  '/sessions/:id/preparations',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const preparations = await db.getTriagePreparations(sessionId);
    res.json(preparations);
  })
);

router.post(
  '/preparations',
  validateBody(triagePreparationSchema),
  asyncHandler(async (req: any, res: any) => {
    const prepData = {
      session_id: req.body.session_id,
      vulnerability_id: req.body.vulnerability_id,
      prep_status: req.body.prep_status || 'pending',
      prep_notes: req.body.prep_notes,
      preliminary_decision: req.body.preliminary_decision,
      priority_flag: req.body.priority_flag || 'medium',
      prep_by: req.body.prep_by,
    };

    const prepId = await db.createTriagePreparation(prepData);
    res.status(201).json({ id: prepId, message: 'Preparation entry created successfully' });
  })
);

router.patch(
  '/preparations/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const prepId = parseInt(req.params.id);
    const updates: any = {};

    if (req.body.prep_status) {
      updates.prep_status = req.body.prep_status;
    }
    if (req.body.prep_notes !== undefined) {
      updates.prep_notes = req.body.prep_notes;
    }
    if (req.body.preliminary_decision) {
      updates.preliminary_decision = req.body.preliminary_decision;
    }
    if (req.body.priority_flag) {
      updates.priority_flag = req.body.priority_flag;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const success = await db.updateTriagePreparation(prepId, updates);
    if (!success) {
      throw new NotFoundError('Preparation entry not found');
    }

    res.json({ message: 'Preparation entry updated successfully' });
  })
);

router.delete(
  '/preparations/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const prepId = parseInt(req.params.id);
    const success = await db.deleteTriagePreparation(prepId);

    if (!success) {
      throw new NotFoundError('Preparation entry not found');
    }

    res.json({ message: 'Preparation entry deleted successfully' });
  })
);

// Bulk plan endpoints
router.get(
  '/sessions/:id/bulk-plans',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const bulkPlans = await db.getTriageBulkPlans(sessionId);
    res.json(bulkPlans);
  })
);

router.post(
  '/bulk-plans',
  validateBody(triageBulkPlanSchema),
  asyncHandler(async (req: any, res: any) => {
    const planData = {
      session_id: req.body.session_id,
      name: req.body.name,
      description: req.body.description,
      filters: req.body.filters,
      estimated_count: req.body.estimated_count || 0,
      action: req.body.action,
      metadata: req.body.metadata,
      created_during_prep: true,
    };

    const planId = await db.createTriageBulkPlan(planData);
    res.status(201).json({ id: planId, message: 'Bulk plan created successfully' });
  })
);

router.post(
  '/bulk-plans/:id/execute',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const planId = parseInt(req.params.id);
    const executedBy = req.body.executed_by || 'unknown';

    const affectedCount = await db.executeBulkPlan(planId, executedBy);
    res.json({
      message: 'Bulk plan executed successfully',
      affected_vulnerabilities: affectedCount,
    });
  })
);

// Session status updates
router.patch(
  '/sessions/:id/status',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const { status, user } = req.body;

    if (!status || !['PREPARING', 'ACTIVE', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const success = await db.updateTriageSessionStatus(sessionId, status, user);
    if (!success) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Session status updated successfully' });
  })
);

// Session metrics
router.get(
  '/sessions/:id/metrics',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const metrics = await db.getTriageSessionMetrics(sessionId);
    res.json(metrics);
  })
);

// Get overdue resolutions
router.get(
  '/overdue',
  asyncHandler(async (req: any, res: any) => {
    const overdueItems = await db.getOverdueResolutions();
    res.json(overdueItems);
  })
);

// Delete triage session
router.delete(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const success = await db.deleteTriageSession(sessionId);

    if (!success) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Triage session deleted successfully' });
  })
);

// Remediations endpoints
router.get(
  '/remediations',
  asyncHandler(async (req: any, res: any) => {
    const { status, assigned_to, overdue } = req.query;
    const remediations = await db.getRemediations({
      status,
      assigned_to,
      overdue: overdue === 'true',
    });
    res.json(remediations);
  })
);

router.get(
  '/remediations/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const remediationId = parseInt(req.params.id);
    const remediation = await db.getRemediationById(remediationId);

    if (!remediation) {
      throw new NotFoundError('Remediation not found');
    }

    res.json(remediation);
  })
);

router.patch(
  '/remediations/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const remediationId = parseInt(req.params.id);
    const { status, notes } = req.body;

    const success = await db.updateRemediation(remediationId, { status, notes });

    if (!success) {
      throw new NotFoundError('Remediation not found');
    }

    res.json({ message: 'Remediation updated successfully' });
  })
);

export default router;
