import { Router } from 'express';
import {
  triageRepository,
  vulnerabilityRepository,
  remediationRepository
} from '../repositories';
import {
  validateParams,
  validateBody,
  validateQuery,
  idParamSchema,
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import { getAuthorName } from '../middleware/userContext';
import Joi from 'joi';

const router = Router();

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
  triage_session_id: Joi.number().integer().required(),
  vulnerability_id: Joi.number().integer().required(),
  status: Joi.string().valid('accepted_risk', 'false_positive', 'needs_remediation', 'duplicate').required(),
  assigned_to: Joi.string().allow('').max(100).optional(),
  target_date: Joi.date().optional(),
  notes: Joi.string().allow('').optional(),
  priority: Joi.string().valid('critical', 'high', 'medium', 'low').optional(),
});

export const triagePreparationSchema = Joi.object({
  triage_session_id: Joi.number().integer().required(),
  vulnerability_id: Joi.number().integer().required(),
  reason: Joi.string().allow('').optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  suggested_action: Joi.string().optional(),
});

export const triageBulkPlanSchema = Joi.object({
  triage_session_id: Joi.number().integer().required(),
  action_type: Joi.string().required(),
  criteria: Joi.object().required(),
  affected_count: Joi.number().integer().optional(),
});

// Get triage report for preparation
router.get(
  '/report',
  validateQuery(triageReportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const days = parseInt(req.query.days as string) || 7;
    const namespace = req.query.namespace as string;

    // Get vulnerabilities that need triaging
    // Sort by first_detected ASC to prioritize older (longer-open) vulnerabilities
    const vulnerabilities = await vulnerabilityRepository.getVulnerabilities({
      status: ['open'],
      namespace,
      limit: 500,
      sort_by: 'first_detected',
      sort_order: 'asc'
    });

    // Enhance each vulnerability with workload details
    const enhancedVulnerabilities = await Promise.all(
      vulnerabilities.data.map(async (vuln) => {
        // Get detailed vulnerability info including workloads
        const detailed = await vulnerabilityRepository.getVulnerabilityById(vuln.id!);
        return {
          ...vuln,
          workloads: detailed?.workloads || []
        };
      })
    );

    res.json({
      days,
      namespace,
      vulnerabilities: enhancedVulnerabilities,
      total: vulnerabilities.pagination.total
    });
  })
);

// Get all triage sessions
router.get(
  '/sessions',
  asyncHandler(async (req: any, res: any) => {
    const sessions = await triageRepository.getTriageSessions();
    res.json(sessions);
  })
);

// Get specific triage session with decisions
router.get(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const session = await triageRepository.getTriageSessionById(sessionId);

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
    // Auto-populate prep_lead from user context if not provided
    const sessionData = {
      ...req.body,
      prep_lead: req.body.prep_lead || getAuthorName(req),
    };
    const sessionId = await triageRepository.createTriageSession(sessionData);
    res.status(201).json({ id: sessionId, message: 'Triage session created' });
  })
);

// Update triage session
router.patch(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const success = await triageRepository.updateTriageSession(sessionId, req.body);

    if (!success) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Triage session updated' });
  })
);

// Update triage session status
router.patch(
  '/sessions/:id/status',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const { status } = req.body;
    // Auto-populate user from OAuth context, fall back to body or anonymous
    const user = getAuthorName(req, req.body.user);

    const session = await triageRepository.updateTriageSessionStatus(sessionId, status, user);

    if (!session) {
      throw new NotFoundError('Triage session not found');
    }

    res.json(session);
  })
);

// Delete triage session
router.delete(
  '/sessions/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const success = await triageRepository.deleteTriageSession(sessionId);

    if (!success) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Triage session deleted' });
  })
);

// Create triage decision
router.post(
  '/decisions',
  validateBody(triageDecisionSchema),
  asyncHandler(async (req: any, res: any) => {
    const decisionId = await triageRepository.createTriageDecision(req.body);

    // Create remediation tracking for vulnerabilities marked as needing remediation
    if (req.body.status === 'needs_remediation') {
      await remediationRepository.createRemediation({
        vulnerability_id: req.body.vulnerability_id,
        triage_decision_id: decisionId,
        assigned_to: req.body.assigned_to,
        target_date: req.body.target_date,
        priority: req.body.priority,
        status: 'planned',
        notes: req.body.notes
      });
    }

    res.status(201).json({ id: decisionId, message: 'Triage decision created' });
  })
);

// Get triage decisions for a session
router.get(
  '/sessions/:id/decisions',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const decisions = await triageRepository.getTriageDecisions(sessionId);
    // Query already aliases 'decision' to 'status', just return as-is
    res.json(decisions);
  })
);

// Create triage preparation
router.post(
  '/preparations',
  validateBody(triagePreparationSchema),
  asyncHandler(async (req: any, res: any) => {
    const prepId = await triageRepository.createTriagePreparation(req.body);
    res.status(201).json({ id: prepId, message: 'Preparation created' });
  })
);

// Get preparations for a session
router.get(
  '/sessions/:id/preparations',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const preparations = await triageRepository.getTriagePreparations(sessionId);
    res.json(preparations);
  })
);

// Delete preparation
router.delete(
  '/preparations/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const prepId = parseInt(req.params.id);
    const success = await triageRepository.deleteTriagePreparation(prepId);

    if (!success) {
      throw new NotFoundError('Preparation not found');
    }

    res.json({ message: 'Preparation deleted' });
  })
);

// Create bulk plan
router.post(
  '/bulk-plans',
  validateBody(triageBulkPlanSchema),
  asyncHandler(async (req: any, res: any) => {
    const planId = await triageRepository.createTriageBulkPlan(req.body);
    res.status(201).json({ id: planId, message: 'Bulk plan created' });
  })
);

// Get bulk plans for a session
router.get(
  '/sessions/:id/bulk-plans',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const plans = await triageRepository.getTriageBulkPlans(sessionId);
    res.json(plans);
  })
);

// Execute bulk plan
router.post(
  '/bulk-plans/:planId/execute',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const planId = parseInt(req.params.planId);

    const affectedCount = await triageRepository.executeBulkPlan(planId);
    res.json({ affected: affectedCount, message: 'Bulk plan executed' });
  })
);

// Get session metrics
router.get(
  '/sessions/:id/metrics',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const metrics = await triageRepository.getTriageSessionMetrics(sessionId);
    res.json(metrics);
  })
);

// Complete triage session
router.post(
  '/sessions/:id/complete',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionId = parseInt(req.params.id);
    const result = await triageRepository.completeTriageSession(sessionId);

    if (!result) {
      throw new NotFoundError('Triage session not found');
    }

    res.json({ message: 'Session completed', metrics: result });
  })
);

export default router;