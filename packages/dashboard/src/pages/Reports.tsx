import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Shield,
  TrendingUp,
  Download,
  Filter,
  AlertTriangle,
  CheckCircle,
  Clock,
  Target,
  Users
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import apiService from '../services/api';
import { formatDate, formatRelativeTime } from '../utils';

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 bg-red-50 border-red-200',
  HIGH: 'text-orange-600 bg-orange-50 border-orange-200',
  MEDIUM: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  LOW: 'text-blue-600 bg-blue-50 border-blue-200',
  UNKNOWN: 'text-gray-600 bg-gray-50 border-gray-200'
};

export function Reports() {
  const [selectedReport, setSelectedReport] = useState<'executive' | 'vulnerability' | 'trends' | 'compliance' | 'risk' | 'sla' | 'namespace'>('executive');
  const [dateRange, setDateRange] = useState(30);
  const [selectedNamespace, setSelectedNamespace] = useState('');
  const [selectedSeverities, setSelectedSeverities] = useState<string[]>([]);

  const reportTypes = [
    {
      id: 'executive',
      name: 'Executive Summary',
      description: 'High-level overview for management',
      icon: BarChart3,
      color: 'text-blue-600'
    },
    {
      id: 'vulnerability',
      name: 'Vulnerability Report',
      description: 'Detailed vulnerability analysis',
      icon: Shield,
      color: 'text-red-600'
    },
    {
      id: 'trends',
      name: 'Trends & Analytics',
      description: 'Historical vulnerability trends',
      icon: TrendingUp,
      color: 'text-green-600'
    },
    {
      id: 'compliance',
      name: 'Compliance Report',
      description: 'Security compliance status',
      icon: CheckCircle,
      color: 'text-purple-600'
    },
    {
      id: 'risk',
      name: 'Risk Assessment',
      description: 'Risk analysis by namespace',
      icon: AlertTriangle,
      color: 'text-orange-600'
    },
    {
      id: 'sla',
      name: 'SLA Performance',
      description: 'Service level agreement metrics',
      icon: Clock,
      color: 'text-indigo-600'
    },
    {
      id: 'namespace',
      name: 'Namespace Comparison',
      description: 'Compare security across namespaces',
      icon: Users,
      color: 'text-teal-600'
    }
  ];

  // Get date range for API calls
  const getDateRange = () => {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - dateRange);

    return {
      start_date: startDate.toISOString().split('T')[0],
      end_date: endDate.toISOString().split('T')[0],
      namespace: selectedNamespace || undefined
    };
  };

  const { data: executiveReport, isLoading: executiveLoading } = useQuery({
    queryKey: ['executive-report', dateRange, selectedNamespace],
    queryFn: () => apiService.getExecutiveSummaryReport(getDateRange()),
    enabled: selectedReport === 'executive'
  });

  const { data: vulnerabilityReport, isLoading: vulnLoading } = useQuery({
    queryKey: ['vulnerability-report', dateRange, selectedNamespace, selectedSeverities],
    queryFn: () => apiService.getVulnerabilityReport({
      ...getDateRange(),
      severity: selectedSeverities.length > 0 ? selectedSeverities : undefined
    }),
    enabled: selectedReport === 'vulnerability'
  });

  const { data: trendsReport, isLoading: trendsLoading } = useQuery({
    queryKey: ['trends-report', dateRange, selectedNamespace],
    queryFn: () => apiService.getVulnerabilityTrendsReport({
      days: dateRange,
      granularity: dateRange <= 30 ? 'daily' : dateRange <= 90 ? 'weekly' : 'monthly',
      namespace: selectedNamespace || undefined
    }),
    enabled: selectedReport === 'trends'
  });

  const { data: complianceReport, isLoading: complianceLoading } = useQuery({
    queryKey: ['compliance-report', selectedNamespace],
    queryFn: () => apiService.getComplianceReport({
      namespace: selectedNamespace || undefined
    }),
    enabled: selectedReport === 'compliance'
  });

  const { data: riskReport, isLoading: riskLoading } = useQuery({
    queryKey: ['risk-report', dateRange, selectedNamespace],
    queryFn: () => apiService.getRiskAssessmentReport(getDateRange()),
    enabled: selectedReport === 'risk'
  });

  const { data: slaReport, isLoading: slaLoading } = useQuery({
    queryKey: ['sla-report', dateRange, selectedNamespace],
    queryFn: () => apiService.getSLAPerformanceReport(getDateRange()),
    enabled: selectedReport === 'sla'
  });

  const { data: namespaceReport, isLoading: namespaceLoading } = useQuery({
    queryKey: ['namespace-report'],
    queryFn: () => apiService.getNamespaceComparisonReport(),
    enabled: selectedReport === 'namespace'
  });

  const handleDownloadCSV = async () => {
    if (selectedReport === 'vulnerability') {
      try {
        const csvData = await apiService.downloadVulnerabilityReport({
          ...getDateRange(),
          severity: selectedSeverities.length > 0 ? selectedSeverities : undefined
        });

        const blob = new Blob([csvData], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vulnerability-report-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } catch (error) {
        console.error('Failed to download CSV:', error);
      }
    }
  };

  const renderExecutiveReport = () => {
    if (executiveLoading) return <div>Loading executive summary...</div>;
    if (!executiveReport) return <div>No data available</div>;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-600">Total Vulnerabilities</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {executiveReport.summary?.total_vulnerabilities || 0}
                  </p>
                </div>
                <Shield className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-600">Critical Issues</p>
                  <p className="text-2xl font-bold text-red-600">
                    {executiveReport.summary?.critical_count || 0}
                  </p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-600">Resolution Rate</p>
                  <p className="text-2xl font-bold text-green-600">
                    {Math.round(((executiveReport.summary?.resolved_count || 0) / (executiveReport.summary?.total_vulnerabilities || 1)) * 100)}%
                  </p>
                </div>
                <Target className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-600">Affected Namespaces</p>
                  <p className="text-2xl font-bold text-purple-600">
                    {executiveReport.summary?.affected_namespaces || 0}
                  </p>
                </div>
                <Users className="h-8 w-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Severity Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">
                  {executiveReport.summary?.critical_count || 0}
                </div>
                <div className="text-sm text-gray-600">Critical</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">
                  {executiveReport.summary?.high_count || 0}
                </div>
                <div className="text-sm text-gray-600">High</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-600">
                  {executiveReport.summary?.medium_count || 0}
                </div>
                <div className="text-sm text-gray-600">Medium</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {executiveReport.summary?.low_count || 0}
                </div>
                <div className="text-sm text-gray-600">Low</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  const renderVulnerabilityReport = () => {
    if (vulnLoading) return <div>Loading vulnerability report...</div>;
    if (!vulnerabilityReport) return <div>No data available</div>;

    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-lg font-semibold">Vulnerability Details</h3>
            <p className="text-gray-600">
              {vulnerabilityReport.total_count} vulnerabilities found
            </p>
          </div>
          <Button onClick={handleDownloadCSV} variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>

        <div className="space-y-3">
          {vulnerabilityReport.vulnerabilities?.slice(0, 20).map((vuln: any) => (
            <Card key={vuln.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Badge className={SEVERITY_COLORS[vuln.severity as keyof typeof SEVERITY_COLORS]}>
                      {vuln.severity}
                    </Badge>
                    <div>
                      <h4 className="font-medium">{vuln.cve_id}</h4>
                      <p className="text-sm text-gray-600">{vuln.package_name} - {vuln.title}</p>
                    </div>
                  </div>
                  <div className="text-right text-sm text-gray-500">
                    <p>{vuln.namespace}</p>
                    <p>{formatRelativeTime(vuln.first_detected)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  };

  const renderCurrentReport = () => {
    switch (selectedReport) {
      case 'executive':
        return renderExecutiveReport();
      case 'vulnerability':
        return renderVulnerabilityReport();
      case 'trends':
        return trendsLoading ? <div>Loading trends...</div> : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Vulnerability Trends</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {trendsReport?.trends?.map((trend: any, index: number) => (
                    <div key={index} className="flex justify-between items-center p-3 bg-gray-50 rounded">
                      <div>
                        <p className="font-medium">{formatDate(trend.period)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{trend.total_vulnerabilities} total</p>
                        <p className="text-sm text-red-600">{trend.critical_count} critical</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        );
      case 'compliance':
        return complianceLoading ? <div>Loading compliance...</div> : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Compliance Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span>Overall Status</span>
                    <Badge variant={complianceReport?.compliance?.compliance_status === 'COMPLIANT' ? 'success' : 'error'}>
                      {complianceReport?.compliance?.compliance_status || 'Unknown'}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Resolution Rate</span>
                    <span className="font-semibold">{complianceReport?.compliance?.resolution_rate || 0}%</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Overdue Critical</span>
                    <span className="font-semibold text-red-600">{complianceReport?.compliance?.overdue_critical || 0}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        );
      case 'risk':
        return riskLoading ? <div>Loading risk assessment...</div> : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {riskReport?.risk_assessment?.map((risk: any) => (
                <Card key={risk.namespace}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {risk.namespace}
                      <Badge variant={risk.risk_level === 'HIGH' ? 'error' : risk.risk_level === 'MEDIUM' ? 'warning' : 'success'}>
                        {risk.risk_level}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span>Total Vulnerabilities</span>
                        <span className="font-semibold">{risk.total_vulnerabilities}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Critical</span>
                        <span className="font-semibold text-red-600">{risk.critical_vulns}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Exposure</span>
                        <span className="font-semibold">{risk.exposure_percentage}%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      case 'sla':
        return slaLoading ? <div>Loading SLA performance...</div> : (
          <div className="space-y-6">
            <div className="space-y-4">
              {slaReport?.sla_performance?.map((sla: any) => (
                <Card key={sla.severity}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <Badge className={SEVERITY_COLORS[sla.severity as keyof typeof SEVERITY_COLORS]}>
                          {sla.severity}
                        </Badge>
                        <div>
                          <p className="font-medium">SLA Target: {sla.sla_target_days} days</p>
                          <p className="text-sm text-gray-600">
                            Avg Resolution: {Math.round(sla.avg_resolution_days || 0)} days
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge variant={sla.sla_met ? 'success' : 'error'}>
                          {sla.sla_met ? 'Met' : 'Missed'}
                        </Badge>
                        <p className="text-sm text-gray-600 mt-1">
                          {sla.resolution_rate}% resolved
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      case 'namespace':
        return namespaceLoading ? <div>Loading namespace comparison...</div> : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {namespaceReport?.namespace_comparison?.map((ns: any) => (
                <Card key={ns.namespace}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {ns.namespace}
                      <Badge variant={ns.risk_level === 'HIGH' ? 'error' : ns.risk_level === 'MEDIUM' ? 'warning' : 'success'}>
                        {ns.risk_level}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span>Vulnerabilities</span>
                        <span className="font-semibold">{ns.total_vulnerabilities}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Critical</span>
                        <span className="font-semibold text-red-600">{ns.critical_count}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>High</span>
                        <span className="font-semibold text-orange-600">{ns.high_count}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Workloads</span>
                        <span className="font-semibold">{ns.total_workloads}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Last Scan</span>
                        <span className="text-sm text-gray-600">
                          {ns.last_scan_date ? formatRelativeTime(ns.last_scan_date) : 'Never'}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      default:
        return <div>Select a report type</div>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Security Reports</h1>
          <p className="text-gray-600">Comprehensive security analysis and compliance reporting</p>
        </div>
      </div>

      {/* Report Type Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {reportTypes.map((report) => {
          const IconComponent = report.icon;
          return (
            <div
              key={report.id}
              className={`cursor-pointer transition-all ${
                selectedReport === report.id ? 'ring-2 ring-blue-500 bg-blue-50' : 'hover:shadow-md'
              }`}
              onClick={() => setSelectedReport(report.id as any)}
            >
              <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-3">
                  <IconComponent className={`h-8 w-8 ${report.color}`} />
                  <div>
                    <h3 className="font-medium">{report.name}</h3>
                    <p className="text-sm text-gray-600">{report.description}</p>
                  </div>
                </div>
              </CardContent>
              </Card>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Filter className="h-5 w-5" />
            <span>Report Filters</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date Range
              </label>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(parseInt(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
                <option value={365}>Last year</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Namespace
              </label>
              <input
                type="text"
                value={selectedNamespace}
                onChange={(e) => setSelectedNamespace(e.target.value)}
                placeholder="All namespaces"
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>

            {selectedReport === 'vulnerability' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Severity Filter
                </label>
                <select
                  multiple
                  value={selectedSeverities}
                  onChange={(e) => {
                    const values = Array.from(e.target.selectedOptions, option => option.value);
                    setSelectedSeverities(values);
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Report Content */}
      <Card>
        <CardHeader>
          <CardTitle>
            {reportTypes.find(r => r.id === selectedReport)?.name}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {renderCurrentReport()}
        </CardContent>
      </Card>
    </div>
  );
}