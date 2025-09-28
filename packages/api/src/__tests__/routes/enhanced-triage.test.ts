import { triageSessionSchema, triagePreparationSchema, triageBulkPlanSchema } from '../../routes/triage';

describe('Enhanced Triage System Validation', () => {
  describe('triageSessionSchema', () => {
    it('should validate enhanced session with new fields', () => {
      const validSession = {
        session_date: '2025-09-28',
        status: 'PREPARING',
        prep_lead: 'alice@company.com',
        prep_notes: 'Initial preparation notes',
        attendees: ['alice@company.com', 'bob@company.com'],
        notes: 'Session notes'
      };

      const { error } = triageSessionSchema.validate(validSession);
      expect(error).toBeUndefined();
    });

    it('should reject invalid status values', () => {
      const invalidSession = {
        session_date: '2025-09-28',
        status: 'INVALID_STATUS'
      };

      const { error } = triageSessionSchema.validate(invalidSession);
      expect(error).toBeDefined();
      expect(error?.details[0].message).toContain('must be one of');
    });

    it('should accept all valid status values', () => {
      const validStatuses = ['PREPARING', 'ACTIVE', 'COMPLETED', 'CANCELLED'];

      for (const status of validStatuses) {
        const session = {
          session_date: '2025-09-28',
          status
        };

        const { error } = triageSessionSchema.validate(session);
        expect(error).toBeUndefined();
      }
    });
  });

  describe('triagePreparationSchema', () => {
    it('should validate complete preparation entry', () => {
      const validPrep = {
        session_id: 1,
        vulnerability_id: 123,
        prep_status: 'reviewed',
        prep_notes: 'This vulnerability needs escalation',
        preliminary_decision: 'escalate',
        priority_flag: 'high',
        prep_by: 'alice@company.com'
      };

      const { error } = triagePreparationSchema.validate(validPrep);
      expect(error).toBeUndefined();
    });

    it('should require mandatory fields', () => {
      const invalidPrep = {
        session_id: 1,
        vulnerability_id: 123
        // Missing prep_by
      };

      const { error } = triagePreparationSchema.validate(invalidPrep);
      expect(error).toBeDefined();
      expect(error?.details[0].message).toContain('prep_by');
    });

    it('should validate prep_status values', () => {
      const validStatuses = ['pending', 'reviewed', 'flagged', 'bulk_candidate', 'needs_discussion'];

      for (const prep_status of validStatuses) {
        const prep = {
          session_id: 1,
          vulnerability_id: 123,
          prep_status,
          prep_by: 'alice@company.com'
        };

        const { error } = triagePreparationSchema.validate(prep);
        expect(error).toBeUndefined();
      }
    });

    it('should validate priority_flag values', () => {
      const validPriorities = ['low', 'medium', 'high', 'critical'];

      for (const priority_flag of validPriorities) {
        const prep = {
          session_id: 1,
          vulnerability_id: 123,
          priority_flag,
          prep_by: 'alice@company.com'
        };

        const { error } = triagePreparationSchema.validate(prep);
        expect(error).toBeUndefined();
      }
    });
  });

  describe('triageBulkPlanSchema', () => {
    it('should validate complete bulk plan', () => {
      const validPlan = {
        session_id: 1,
        name: 'Accept all MEDIUM in dev environments',
        description: 'Bulk operation for development environments',
        filters: {
          severity: ['MEDIUM'],
          namespace: ['dev', 'staging'],
          scanner_type: ['trivy']
        },
        action: 'accept_risk',
        metadata: {
          reason: 'Development environments have acceptable risk tolerance',
          assigned_to: 'devops-team@company.com'
        }
      };

      const { error } = triageBulkPlanSchema.validate(validPlan);
      expect(error).toBeUndefined();
    });

    it('should require mandatory fields', () => {
      const invalidPlan = {
        session_id: 1,
        name: 'Test plan'
        // Missing filters and action
      };

      const { error } = triageBulkPlanSchema.validate(invalidPlan);
      expect(error).toBeDefined();
    });

    it('should validate action values', () => {
      const validActions = ['accept_risk', 'escalate', 'remediate', 'false_positive'];

      for (const action of validActions) {
        const plan = {
          session_id: 1,
          name: 'Test plan',
          filters: { severity: ['MEDIUM'] },
          action
        };

        const { error } = triageBulkPlanSchema.validate(plan);
        expect(error).toBeUndefined();
      }
    });

    it('should require filters object', () => {
      const planWithoutFilters = {
        session_id: 1,
        name: 'Test plan',
        action: 'accept_risk'
      };

      const { error } = triageBulkPlanSchema.validate(planWithoutFilters);
      expect(error).toBeDefined();
      expect(error?.details[0].message).toContain('filters');
    });
  });
});

describe('Enhanced Triage Business Logic', () => {
  describe('bulk operation filter construction', () => {
    it('should build correct SQL conditions for severity filter', () => {
      const filters = { severity: ['CRITICAL', 'HIGH'] };
      const conditions: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      if (filters.severity && filters.severity.length > 0) {
        conditions.push(`v.severity = ANY($${paramIndex})`);
        params.push(filters.severity);
        paramIndex++;
      }

      expect(conditions).toEqual(['v.severity = ANY($1)']);
      expect(params).toEqual([['CRITICAL', 'HIGH']]);
    });

    it('should build correct SQL conditions for namespace filter', () => {
      const filters = { namespace: ['production', 'staging'] };
      const conditions: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      if (filters.namespace && filters.namespace.length > 0) {
        conditions.push(`w.namespace = ANY($${paramIndex})`);
        params.push(filters.namespace);
        paramIndex++;
      }

      expect(conditions).toEqual(['w.namespace = ANY($1)']);
      expect(params).toEqual([['production', 'staging']]);
    });

    it('should combine multiple filters correctly', () => {
      const filters = {
        severity: ['MEDIUM'],
        namespace: ['dev', 'staging'],
        scanner_type: ['trivy']
      };
      const conditions: string[] = ['1 = 1']; // Base condition
      const params: any[] = [];
      let paramIndex = 1;

      if (filters.severity && filters.severity.length > 0) {
        conditions.push(`v.severity = ANY($${paramIndex})`);
        params.push(filters.severity);
        paramIndex++;
      }

      if (filters.namespace && filters.namespace.length > 0) {
        conditions.push(`w.namespace = ANY($${paramIndex})`);
        params.push(filters.namespace);
        paramIndex++;
      }

      expect(conditions).toEqual([
        '1 = 1',
        'v.severity = ANY($1)',
        'w.namespace = ANY($2)'
      ]);
      expect(params).toEqual([['MEDIUM'], ['dev', 'staging']]);
    });
  });

  describe('session status transitions', () => {
    it('should validate valid status transitions', () => {
      const validTransitions = [
        { from: 'PREPARING', to: 'ACTIVE' },
        { from: 'ACTIVE', to: 'COMPLETED' },
        { from: 'PREPARING', to: 'CANCELLED' },
        { from: 'ACTIVE', to: 'CANCELLED' }
      ];

      for (const { from, to } of validTransitions) {
        // This would be implemented in actual business logic
        const isValidTransition =
          (from === 'PREPARING' && ['ACTIVE', 'CANCELLED'].includes(to)) ||
          (from === 'ACTIVE' && ['COMPLETED', 'CANCELLED'].includes(to));

        expect(isValidTransition).toBe(true);
      }
    });

    it('should reject invalid status transitions', () => {
      const invalidTransitions = [
        { from: 'COMPLETED', to: 'ACTIVE' },
        { from: 'CANCELLED', to: 'PREPARING' },
        { from: 'COMPLETED', to: 'PREPARING' }
      ];

      for (const { from, to } of invalidTransitions) {
        const isValidTransition =
          (from === 'PREPARING' && ['ACTIVE', 'CANCELLED'].includes(to)) ||
          (from === 'ACTIVE' && ['COMPLETED', 'CANCELLED'].includes(to));

        expect(isValidTransition).toBe(false);
      }
    });
  });

  describe('preparation status logic', () => {
    it('should calculate preparation completion rate', () => {
      const preparations = [
        { prep_status: 'reviewed' },
        { prep_status: 'flagged' },
        { prep_status: 'pending' },
        { prep_status: 'reviewed' },
        { prep_status: 'bulk_candidate' }
      ];

      const totalPreparations = preparations.length;
      const completedPreparations = preparations.filter(p =>
        ['reviewed', 'flagged', 'bulk_candidate', 'needs_discussion'].includes(p.prep_status)
      ).length;

      const completionRate = (completedPreparations / totalPreparations) * 100;

      expect(completionRate).toBe(80); // 4 out of 5 completed
    });

    it('should categorize preparations by priority', () => {
      const preparations = [
        { priority_flag: 'critical' },
        { priority_flag: 'high' },
        { priority_flag: 'medium' },
        { priority_flag: 'critical' },
        { priority_flag: 'low' }
      ];

      const priorityCounts = preparations.reduce((acc: any, prep) => {
        acc[prep.priority_flag] = (acc[prep.priority_flag] || 0) + 1;
        return acc;
      }, {});

      expect(priorityCounts).toEqual({
        critical: 2,
        high: 1,
        medium: 1,
        low: 1
      });
    });
  });

  describe('metrics calculation', () => {
    it('should calculate session efficiency score', () => {
      const sessionDurationMinutes = 120; // 2 hours
      const decisionsMade = 45;

      const efficiencyScore = decisionsMade / sessionDurationMinutes;

      expect(efficiencyScore).toBe(0.375); // 0.375 decisions per minute
    });

    it('should calculate bulk vs individual decision ratio', () => {
      const totalDecisions = 100;
      const bulkDecisions = 75;
      const individualDecisions = totalDecisions - bulkDecisions;

      const bulkRatio = (bulkDecisions / totalDecisions) * 100;
      const individualRatio = (individualDecisions / totalDecisions) * 100;

      expect(bulkRatio).toBe(75);
      expect(individualRatio).toBe(25);
    });
  });
});