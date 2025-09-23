import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { validateQuery, validateBody, vulnerabilityListSchema } from '../../middleware/validation';

describe('Validation Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = {};
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    mockNext = jest.fn();
  });

  describe('validateQuery', () => {
    it('should pass validation with valid query parameters', () => {
      const schema = Joi.object({ page: Joi.number().min(1) });
      mockReq.query = { page: '1' };

      const middleware = validateQuery(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should return 400 for invalid query parameters', () => {
      const schema = Joi.object({ page: Joi.number().min(1) });
      mockReq.query = { page: 'invalid' };

      const middleware = validateQuery(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Validation error'
        })
      );
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('validateBody', () => {
    it('should pass validation with valid body', () => {
      const schema = Joi.object({ name: Joi.string().required() });
      mockReq.body = { name: 'test' };

      const middleware = validateBody(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should return 400 for missing required fields', () => {
      const schema = Joi.object({ name: Joi.string().required() });
      mockReq.body = {};

      const middleware = validateBody(schema);
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe('vulnerabilityListSchema', () => {
    it('should accept valid severity values', () => {
      const { error } = vulnerabilityListSchema.validate({
        severity: ['CRITICAL', 'HIGH']
      });
      expect(error).toBeUndefined();
    });

    it('should reject invalid severity values', () => {
      const { error } = vulnerabilityListSchema.validate({
        severity: ['INVALID']
      });
      expect(error).toBeDefined();
    });

    it('should set default values', () => {
      const { value } = vulnerabilityListSchema.validate({});
      expect(value.page).toBe(1);
      expect(value.limit).toBe(50);
      expect(value.sort_by).toBe('first_detected');
      expect(value.sort_order).toBe('desc');
    });

    it('should limit page and limit values', () => {
      const { error } = vulnerabilityListSchema.validate({
        page: 0,
        limit: 200
      });
      expect(error).toBeDefined();
    });
  });
});