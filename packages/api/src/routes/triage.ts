import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import {
  validateParams,
  validateBody,
  validateQuery,
  idParamSchema
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import Joi from 'joi';

const router = Router();
const db = new ApiDatabase();

// Validation schemas
const triageReportQuerySchema = Joi.object({
  days: Joi.number().integer().min(1).max(90).default(7),
  namespace: Joi.string().optional()
});

const triageSessionSchema = Joi.object({
  session_date: Joi.date().required(),
  attendees: Joi.array().items(Joi.string()).optional(),
  notes: Joi.string().optional()
});

const triageDecisionSchema = Joi.object({
  session_id: Joi.number().integer().required(),
  vulnerability_id: Joi.number().integer().required(),
  decision: Joi.string().valid('accept_risk', 'escalate', 'remediate', 'false_positive').required(),
  assigned_to: Joi.string().max(100).optional(),
  target_date: Joi.date().optional(),
  notes: Joi.string().optional()
});

// Generate triage report data
router.get('/report',
  validateQuery(triageReportQuerySchema),
  asyncHandler(async (req: any, res: any) => {
    const days = parseInt(req.query.days as string) || 7;
    const namespace = req.query.namespace as string;

    const report = await db.getTriageReport(days, namespace);
    res.json(report);
  })
);

// Get all triage sessions
router.get('/sessions',
  asyncHandler(async (req: any, res: any) => {
    const sessions = await db.getTriageSessions();
    res.json(sessions);
  })
);

// Get specific triage session with decisions
router.get('/sessions/:id',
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
router.post('/sessions',
  validateBody(triageSessionSchema),
  asyncHandler(async (req: any, res: any) => {
    const sessionData = {
      session_date: req.body.session_date,
      attendees: req.body.attendees || [],
      notes: req.body.notes
    };

    const sessionId = await db.createTriageSession(sessionData);
    res.status(201).json({ id: sessionId, message: 'Triage session created successfully' });
  })
);

// Update triage session
router.patch('/sessions/:id',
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

// Add decision to triage session
router.post('/decisions',
  validateBody(triageDecisionSchema),
  asyncHandler(async (req: any, res: any) => {
    const decisionData = {
      session_id: req.body.session_id,
      vulnerability_id: req.body.vulnerability_id,
      decision: req.body.decision,
      assigned_to: req.body.assigned_to,
      target_date: req.body.target_date,
      notes: req.body.notes
    };

    const decisionId = await db.createTriageDecision(decisionData);
    res.status(201).json({ id: decisionId, message: 'Triage decision recorded successfully' });
  })
);

// Get overdue resolutions
router.get('/overdue',
  asyncHandler(async (req: any, res: any) => {
    const overdueItems = await db.getOverdueResolutions();
    res.json(overdueItems);
  })
);

export default router;