import { NextFunction, Request, Response } from 'express';
import Joi from 'joi';

export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.query);
    if (error) {
      return res.status(400).json({
        error: 'Validation error',
        details: error.details.map(detail => detail.message),
      });
    }

    // Ensure severity and status are always arrays for SQL ANY() operator
    if (value.severity !== undefined && !Array.isArray(value.severity)) {
      value.severity = [value.severity];
    }
    if (value.status !== undefined && !Array.isArray(value.status)) {
      value.status = [value.status];
    }

    // Replace req.query property entirely using defineProperty
    // This is necessary because Object.assign converts arrays back to strings
    Object.defineProperty(req, 'query', {
      value: value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    next();
  };
};

export const validateBody = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation error',
        details: error.details.map(detail => detail.message),
      });
    }
    // Replace req.body entirely with validated value
    req.body = value;
    next();
  };
};

export const validateParams = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.params);
    if (error) {
      return res.status(400).json({
        error: 'Validation error',
        details: error.details.map(detail => detail.message),
      });
    }
    // Replace req.params entirely with validated value
    req.params = value;
    next();
  };
};

export const vulnerabilityListSchema = Joi.object({
  severity: Joi.alternatives()
    .try(
      Joi.array().items(Joi.string().valid('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')),
      Joi.string().valid('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')
    )
    .custom((value) => {
      // Always return as array for SQL ANY() operator
      if (value === undefined) return value;
      return Array.isArray(value) ? value : [value];
    }),
  status: Joi.alternatives()
    .try(
      Joi.array().items(Joi.string().valid('open', 'resolved', 'false_positive', 'accepted_risk', 'triaged')),
      Joi.string().valid('open', 'resolved', 'false_positive', 'accepted_risk', 'triaged')
    )
    .custom((value) => {
      // Always return as array for SQL ANY() operator
      if (value === undefined) return value;
      return Array.isArray(value) ? value : [value];
    }),
  namespace: Joi.string(),
  scanner_type: Joi.string(),
  search: Joi.string(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
  sort_by: Joi.string()
    .valid('severity', 'first_detected', 'last_seen', 'cve_id')
    .default('first_detected'),
  sort_order: Joi.string().valid('asc', 'desc').default('desc'),
});

export const idParamSchema = Joi.object({
  id: Joi.number().integer().min(1).required(),
});

export const updateStatusSchema = Joi.object({
  status: Joi.string().valid('open', 'resolved', 'false_positive', 'accepted_risk', 'triaged').required(),
});

export const commentSchema = Joi.object({
  comment: Joi.string().min(1).max(2000).required(),
  comment_type: Joi.string().valid('triage', 'escalation', 'resolution').required(),
  author: Joi.string().min(1).max(100).optional(), // Optional - auto-populated from user context
});

export const deleteCommentParamsSchema = Joi.object({
  id: Joi.number().integer().min(1).required(),
  commentId: Joi.number().integer().min(1).required(),
});

export const escalationSchema = Joi.object({
  vulnerability_id: Joi.number().integer().required(),
  escalation_level: Joi.number().integer().min(1).max(5).required(),
  escalated_by: Joi.string().max(100),
  reason: Joi.string().max(500),
});
