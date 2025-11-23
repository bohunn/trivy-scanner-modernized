import { MetricsService } from '../../services/MetricsService';
import { Pool } from 'pg';

describe('MetricsService', () => {
  let service: MetricsService;
  let mockPool: jest.Mocked<Pool>;

  beforeEach(() => {
    mockPool = {
      query: jest.fn()
    } as any;

    service = new MetricsService(mockPool);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getDashboardMetrics', () => {
    it('should return dashboard metrics for a namespace', async () => {
      const namespace = 'production';

      // Mock total vulnerabilities by severity
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { severity: 'CRITICAL', count: '5' },
          { severity: 'HIGH', count: '15' },
          { severity: 'MEDIUM', count: '30' },
          { severity: 'LOW', count: '10' }
        ]
      });

      // Mock vulnerabilities by status
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { status: 'open', count: '40' },
          { status: 'resolved', count: '15' },
          { status: 'false_positive', count: '5' }
        ]
      });

      // Mock overdue vulnerabilities
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { severity: 'CRITICAL', overdue_count: '2' },
          { severity: 'HIGH', overdue_count: '5' }
        ]
      });

      // Mock affected workloads
      mockPool.query.mockResolvedValueOnce({
        rows: [{ affected_workloads: '8' }]
      });

      // Mock trend data
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { date: '2023-01-01', critical: 3, high: 10, medium: 25, low: 8 },
          { date: '2023-01-02', critical: 5, high: 15, medium: 30, low: 10 }
        ]
      });

      const result = await service.getDashboardMetrics({ namespace });

      expect(result.totalVulnerabilities).toBe(60);
      expect(result.severityDistribution.CRITICAL).toBe(5);
      expect(result.severityDistribution.HIGH).toBe(15);
      expect(result.statusDistribution.open).toBe(40);
      expect(result.overdueCount).toBe(7);
      expect(result.affectedWorkloads).toBe(8);
      expect(result.trend).toHaveLength(2);
      expect(mockPool.query).toHaveBeenCalledTimes(5);
    });

    it('should handle empty results gracefully', async () => {
      mockPool.query.mockResolvedValue({ rows: [] });

      const result = await service.getDashboardMetrics({ namespace: 'empty' });

      expect(result.totalVulnerabilities).toBe(0);
      expect(result.severityDistribution.CRITICAL).toBe(0);
      expect(result.overdueCount).toBe(0);
      expect(result.affectedWorkloads).toBe(0);
      expect(result.trend).toEqual([]);
    });
  });

  describe('getSLACompliance', () => {
    it('should calculate SLA compliance percentages', async () => {
      // Mock critical vulnerabilities (7 days SLA)
      mockPool.query.mockResolvedValueOnce({
        rows: [{ total: '10', overdue: '2' }]
      });

      // Mock high vulnerabilities (30 days SLA)
      mockPool.query.mockResolvedValueOnce({
        rows: [{ total: '20', overdue: '5' }]
      });

      // Mock medium vulnerabilities (60 days SLA)
      mockPool.query.mockResolvedValueOnce({
        rows: [{ total: '30', overdue: '3' }]
      });

      // Mock low vulnerabilities (90 days SLA)
      mockPool.query.mockResolvedValueOnce({
        rows: [{ total: '15', overdue: '1' }]
      });

      const result = await service.getSLACompliance({ namespace: 'production' });

      expect(result.critical.total).toBe(10);
      expect(result.critical.overdue).toBe(2);
      expect(result.critical.compliance).toBe(80); // (10-2)/10 * 100

      expect(result.high.total).toBe(20);
      expect(result.high.overdue).toBe(5);
      expect(result.high.compliance).toBe(75); // (20-5)/20 * 100

      expect(result.medium.compliance).toBe(90); // (30-3)/30 * 100
      expect(result.low.compliance).toBeCloseTo(93.33, 1); // (15-1)/15 * 100
    });

    it('should handle zero total vulnerabilities', async () => {
      mockPool.query.mockResolvedValue({
        rows: [{ total: '0', overdue: '0' }]
      });

      const result = await service.getSLACompliance({ namespace: 'empty' });

      expect(result.critical.total).toBe(0);
      expect(result.critical.overdue).toBe(0);
      expect(result.critical.compliance).toBe(100); // No vulnerabilities means 100% compliance
    });
  });

  describe('getVulnerabilityTrends', () => {
    it('should retrieve vulnerability trends within date range', async () => {
      const params = {
        namespace: 'production',
        startDate: '2023-01-01',
        endDate: '2023-01-31'
      };

      mockPool.query.mockResolvedValueOnce({
        rows: [
          { date: '2023-01-01', critical: 5, high: 10, medium: 20, low: 15, total: 50 },
          { date: '2023-01-02', critical: 4, high: 12, medium: 18, low: 16, total: 50 },
          { date: '2023-01-03', critical: 6, high: 11, medium: 19, low: 14, total: 50 }
        ]
      });

      const result = await service.getVulnerabilityTrends(params);

      expect(result).toHaveLength(3);
      expect(result[0].date).toBe('2023-01-01');
      expect(result[0].critical).toBe(5);
      expect(result[2].total).toBe(50);
    });
  });

  describe('getRiskAssessmentReport', () => {
    it('should generate risk assessment report', async () => {
      // Mock overall risk score
      mockPool.query.mockResolvedValueOnce({
        rows: [{ risk_score: 75 }]
      });

      // Mock vulnerabilities by severity
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { severity: 'CRITICAL', count: '10' },
          { severity: 'HIGH', count: '20' }
        ]
      });

      // Mock high risk workloads
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { workload_name: 'api-gateway', critical_count: 5, high_count: 10 },
          { workload_name: 'payment-service', critical_count: 3, high_count: 8 }
        ]
      });

      // Mock risk trend
      mockPool.query.mockResolvedValueOnce({
        rows: [
          { date: '2023-01-01', risk_score: 70 },
          { date: '2023-01-02', risk_score: 75 }
        ]
      });

      const result = await service.getRiskAssessmentReport({
        namespace: 'production',
        startDate: '2023-01-01',
        endDate: '2023-01-31'
      });

      expect(result.overallRiskScore).toBe(75);
      expect(result.vulnerabilitiesBySeverity).toHaveLength(2);
      expect(result.highRiskWorkloads).toHaveLength(2);
      expect(result.riskTrend).toHaveLength(2);
    });
  });

  describe('convertToCSV', () => {
    it('should convert data array to CSV format', () => {
      const data = [
        { name: 'test1', value: 10, status: 'active' },
        { name: 'test2', value: 20, status: 'inactive' }
      ];

      const csv = service.convertToCSV(data);

      expect(csv).toContain('name,value,status');
      expect(csv).toContain('test1,10,active');
      expect(csv).toContain('test2,20,inactive');
    });

    it('should handle empty data array', () => {
      const csv = service.convertToCSV([]);
      expect(csv).toBe('');
    });

    it('should escape values with commas', () => {
      const data = [
        { description: 'value, with comma', count: 5 }
      ];

      const csv = service.convertToCSV(data);

      expect(csv).toContain('"value, with comma"');
    });
  });
});