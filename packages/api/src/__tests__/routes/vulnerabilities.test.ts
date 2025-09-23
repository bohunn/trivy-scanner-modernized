import { vulnerabilityListSchema, updateStatusSchema, commentSchema } from '../../middleware/validation';

describe('Vulnerability Route Validation', () => {
  describe('vulnerabilityListSchema', () => {
    it('should validate correct query parameters', () => {
      const validQuery = {
        severity: ['CRITICAL', 'HIGH'],
        status: ['open'],
        page: 1,
        limit: 25
      };

      const { error } = vulnerabilityListSchema.validate(validQuery);
      expect(error).toBeUndefined();
    });

    it('should reject invalid severity values', () => {
      const invalidQuery = {
        severity: ['INVALID_SEVERITY']
      };

      const { error } = vulnerabilityListSchema.validate(invalidQuery);
      expect(error).toBeDefined();
      expect(error?.details[0].message).toContain('must be one of');
    });

    it('should enforce page and limit constraints', () => {
      const invalidQuery = {
        page: 0,
        limit: 200
      };

      const { error } = vulnerabilityListSchema.validate(invalidQuery);
      expect(error).toBeDefined();
    });
  });

  describe('updateStatusSchema', () => {
    it('should validate correct status values', () => {
      const validStatus = { status: 'resolved' };
      const { error } = updateStatusSchema.validate(validStatus);
      expect(error).toBeUndefined();
    });

    it('should reject invalid status values', () => {
      const invalidStatus = { status: 'invalid_status' };
      const { error } = updateStatusSchema.validate(invalidStatus);
      expect(error).toBeDefined();
    });
  });

  describe('commentSchema', () => {
    it('should validate correct comment data', () => {
      const validComment = {
        comment: 'This is a valid comment',
        comment_type: 'triage',
        author: 'test-user'
      };

      const { error } = commentSchema.validate(validComment);
      expect(error).toBeUndefined();
    });

    it('should reject empty comments', () => {
      const invalidComment = {
        comment: '',
        comment_type: 'triage',
        author: 'test-user'
      };

      const { error } = commentSchema.validate(invalidComment);
      expect(error).toBeDefined();
    });

    it('should reject invalid comment types', () => {
      const invalidComment = {
        comment: 'Valid comment',
        comment_type: 'invalid_type',
        author: 'test-user'
      };

      const { error } = commentSchema.validate(invalidComment);
      expect(error).toBeDefined();
    });
  });
});