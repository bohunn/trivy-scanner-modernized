import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, AlertTriangle, Shield, Clock, CheckCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { CriticalAlertBanner } from '../components/CriticalAlertBanner';
import { SeverityHeatmap } from '../components/SeverityHeatmap';
import { dashboardService, scanService } from '../services/api';
import { formatRelativeTime } from '../utils';

const SEVERITY_COLORS = {
  CRITICAL: '#dc2626',
  HIGH: '#f59e0b',
  MEDIUM: '#eab308',
  LOW: '#3b82f6',
  UNKNOWN: '#6b7280'
};

export function Dashboard() {
  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: () => dashboardService.getMetrics(),
    refetchInterval: 30000
  });

  const { data: trends, isLoading: trendsLoading } = useQuery({
    queryKey: ['vulnerability-trends'],
    queryFn: () => dashboardService.getTrends(30),
    refetchInterval: 60000
  });

  const { data: slaMetrics, isLoading: slaLoading } = useQuery({
    queryKey: ['sla-metrics'],
    queryFn: () => dashboardService.getSLAMetrics(),
    refetchInterval: 30000
  });

  const { data: recentScans, isLoading: scansLoading } = useQuery({
    queryKey: ['recent-scans'],
    queryFn: () => scanService.getScans(5),
    refetchInterval: 30000
  });

  if (metricsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-16 bg-gray-200 rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const severityData = metrics ? [
    { name: 'Critical', value: metrics.by_severity.CRITICAL, color: SEVERITY_COLORS.CRITICAL },
    { name: 'High', value: metrics.by_severity.HIGH, color: SEVERITY_COLORS.HIGH },
    { name: 'Medium', value: metrics.by_severity.MEDIUM, color: SEVERITY_COLORS.MEDIUM },
    { name: 'Low', value: metrics.by_severity.LOW, color: SEVERITY_COLORS.LOW },
    { name: 'Unknown', value: metrics.by_severity.UNKNOWN, color: SEVERITY_COLORS.UNKNOWN }
  ].filter(item => item.value > 0) : [];


  return (
    <div className="space-y-6">
      {/* Critical Alert Banner */}
      {metrics && (
        <CriticalAlertBanner
          criticalCount={metrics.by_severity.CRITICAL || 0}
          highCount={metrics.by_severity.HIGH || 0}
          overdueCritical={slaMetrics?.overdue_critical}
          overdueHigh={slaMetrics?.overdue_high}
        />
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Active Vulnerabilities</p>
                <p className="text-2xl font-bold text-gray-900">{metrics?.total_active_vulnerabilities || metrics?.by_status.open || 0}</p>
                <p className="text-xs text-gray-500">
                  {metrics?.by_status.resolved || 0} resolved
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
                <p className="text-sm font-medium text-gray-600">Critical & High</p>
                <p className="text-2xl font-bold text-red-600">
                  {(metrics?.by_severity.CRITICAL || 0) + (metrics?.by_severity.HIGH || 0)}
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
                <p className="text-sm font-medium text-gray-600">Open Issues</p>
                <p className="text-2xl font-bold text-orange-600">{metrics?.by_status.open || 0}</p>
                <p className="text-xs text-gray-500">Unresolved</p>
              </div>
              <AlertTriangle className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Recent Scans</p>
                <p className="text-2xl font-bold text-gray-900">{metrics?.recent_scans || 0}</p>
                <p className="text-xs text-gray-500">Last 7 days</p>
              </div>
              <TrendingUp className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Active Escalations</p>
                <p className="text-2xl font-bold text-orange-600">{metrics?.active_escalations || 0}</p>
              </div>
              <Clock className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Status & Resolution Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-sm font-medium text-gray-700">Open</span>
                </div>
                <span className="text-lg font-bold text-gray-900">{metrics?.by_status.open || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium text-gray-700">Resolved</span>
                </div>
                <span className="text-lg font-bold text-gray-900">{metrics?.by_status.resolved || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                  <span className="text-sm font-medium text-gray-700">Accepted Risk</span>
                </div>
                <span className="text-lg font-bold text-gray-900">{metrics?.by_status.accepted_risk || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-3 h-3 bg-gray-500 rounded-full"></div>
                  <span className="text-sm font-medium text-gray-700">False Positives</span>
                </div>
                <span className="text-lg font-bold text-gray-900">{metrics?.by_status.false_positive || 0}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resolution Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Average Resolution Time</span>
                  <span className="text-2xl font-bold text-blue-600">
                    {metrics?.avg_resolution_time_days?.toFixed(1) || '0.0'} days
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full"
                    style={{ width: `${Math.min((30 - (metrics?.avg_resolution_time_days || 0)) / 30 * 100, 100)}%` }}
                  ></div>
                </div>
                <p className="text-xs text-gray-500 mt-1">Target: 30 days</p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <p className="text-sm text-gray-600">Resolution Rate</p>
                  <p className="text-xl font-bold text-green-600">
                    {metrics && metrics.by_status.resolved > 0
                      ? ((metrics.by_status.resolved / (metrics.by_status.open + metrics.by_status.resolved + metrics.by_status.accepted_risk + metrics.by_status.false_positive)) * 100).toFixed(0)
                      : 0}%
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Active Issues</p>
                  <p className="text-xl font-bold text-orange-600">
                    {(metrics?.by_status.open || 0) + (metrics?.active_escalations || 0)}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vulnerability Trends */}
        <Card>
          <CardHeader>
            <CardTitle>Vulnerability Trends (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {trendsLoading ? (
              <div className="h-64 animate-pulse bg-gray-200 rounded"></div>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) => new Date(value).toLocaleDateString()}
                  />
                  <YAxis />
                  <Tooltip
                    labelFormatter={(value) => new Date(value).toLocaleDateString()}
                  />
                  <Bar dataKey="critical" stackId="a" fill={SEVERITY_COLORS.CRITICAL} />
                  <Bar dataKey="high" stackId="a" fill={SEVERITY_COLORS.HIGH} />
                  <Bar dataKey="medium" stackId="a" fill={SEVERITY_COLORS.MEDIUM} />
                  <Bar dataKey="low" stackId="a" fill={SEVERITY_COLORS.LOW} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Severity Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {severityData.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={severityData}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {severityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-gray-500">
                No vulnerability data available
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Severity by Namespace Heatmap */}
      <Card>
        <CardHeader>
          <CardTitle>Severity Distribution by Namespace</CardTitle>
        </CardHeader>
        <CardContent>
          <SeverityHeatmap maxNamespaces={8} />
        </CardContent>
      </Card>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SLA Compliance */}
        <Card>
          <CardHeader>
            <CardTitle>SLA Compliance</CardTitle>
          </CardHeader>
          <CardContent>
            {slaLoading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-4 bg-gray-200 rounded animate-pulse"></div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Critical SLA</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold">
                      {slaMetrics?.critical_sla_compliance.toFixed(1)}%
                    </span>
                    {(slaMetrics?.critical_sla_compliance || 0) >= 90 ? (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-red-500" />
                    )}
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full"
                    style={{ width: `${slaMetrics?.critical_sla_compliance || 0}%` }}
                  ></div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">High SLA</span>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold">
                      {slaMetrics?.high_sla_compliance.toFixed(1)}%
                    </span>
                    {(slaMetrics?.high_sla_compliance || 0) >= 85 ? (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    )}
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-green-600 h-2 rounded-full"
                    style={{ width: `${slaMetrics?.high_sla_compliance || 0}%` }}
                  ></div>
                </div>

                {slaMetrics && (slaMetrics.overdue_critical > 0 || slaMetrics.overdue_high > 0) && (
                  <div className="mt-4 p-3 bg-red-50 rounded-lg">
                    <p className="text-sm text-red-800">
                      <strong>Overdue:</strong> {slaMetrics.overdue_critical} critical, {slaMetrics.overdue_high} high
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Scans */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Scans</CardTitle>
          </CardHeader>
          <CardContent>
            {scansLoading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-12 bg-gray-200 rounded animate-pulse"></div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {recentScans?.map((scan) => (
                  <div key={scan.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="text-sm font-medium">{scan.scan_label}</p>
                      <p className="text-xs text-gray-500">{scan.namespace}</p>
                    </div>
                    <div className="text-right">
                      <Badge
                        variant={
                          scan.status === 'completed' ? 'success' :
                          scan.status === 'failed' ? 'error' : 'warning'
                        }
                      >
                        {scan.status}
                      </Badge>
                      <p className="text-xs text-gray-500 mt-1">
                        {formatRelativeTime(scan.started_at)}
                      </p>
                    </div>
                  </div>
                )) || (
                  <div className="text-center py-8">
                    <div className="bg-gray-100 rounded-full p-3 w-12 h-12 mx-auto mb-3 flex items-center justify-center">
                      <Shield className="h-5 w-5 text-gray-400" />
                    </div>
                    <p className="text-sm font-medium text-gray-700 mb-1">No recent scans</p>
                    <p className="text-xs text-gray-500">
                      Scans will appear here once they are triggered.
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}