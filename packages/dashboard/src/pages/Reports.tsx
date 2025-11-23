import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Shield,
  TrendingUp,
  Download,
  Filter,
  Users
} from 'lucide-react';
import jsPDF from 'jspdf';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { reportService } from '../services/api';
import { formatDate, formatRelativeTime } from '../utils';

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 bg-red-50 border-red-200',
  HIGH: 'text-orange-600 bg-orange-50 border-orange-200',
  MEDIUM: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  LOW: 'text-blue-600 bg-blue-50 border-blue-200',
  UNKNOWN: 'text-gray-600 bg-gray-50 border-gray-200'
};

export function Reports() {
  const [selectedReport, setSelectedReport] = useState<'vulnerability' | 'progress' | 'namespace'>('vulnerability');
  const [dateRange, setDateRange] = useState(30);
  const [selectedNamespace, setSelectedNamespace] = useState('');
  const [selectedNamespaces, setSelectedNamespaces] = useState<string[]>([]);
  const [selectedSeverities, setSelectedSeverities] = useState<string[]>([]);
  const [availableNamespaces, setAvailableNamespaces] = useState<string[]>([]);

  const reportTypes = [
    {
      id: 'vulnerability',
      name: 'Vulnerability Report',
      description: 'CVEs by namespace, image, and package',
      icon: Shield,
      color: 'text-red-600'
    },
    {
      id: 'progress',
      name: 'Team Progress',
      description: 'Weekly/monthly progress summary',
      icon: TrendingUp,
      color: 'text-green-600'
    },
    {
      id: 'namespace',
      name: 'Namespace Summary',
      description: 'Vulnerabilities by team/namespace',
      icon: Users,
      color: 'text-blue-600'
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

  // Fetch available namespaces for selection
  // TODO: Replace with actual namespace endpoint when available
  const { data: namespacesData } = useQuery({
    queryKey: ['available-namespaces'],
    queryFn: () => reportService.getVulnerabilityReport({})
  });

  // Update available namespaces when data changes
  useEffect(() => {
    if (namespacesData && typeof namespacesData !== 'string' && 'namespace_comparison' in namespacesData) {
      const namespaces = (namespacesData as any).namespace_comparison.map((ns: any) => ns.namespace);
      setAvailableNamespaces(namespaces);
    }
  }, [namespacesData]);

  const { data: vulnerabilityReport, isLoading: vulnLoading } = useQuery({
    queryKey: ['vulnerability-report', dateRange, selectedNamespace, selectedSeverities, selectedNamespaces],
    queryFn: () => reportService.getVulnerabilityReport({
      ...getDateRange(),
      severity: selectedSeverities.length > 0 ? selectedSeverities : undefined,
      namespaces: selectedNamespaces.length > 0 ? selectedNamespaces : undefined
    }),
    enabled: selectedReport === 'vulnerability'
  });

  const { data: progressReport, isLoading: progressLoading } = useQuery({
    queryKey: ['progress-report', dateRange, selectedNamespace],
    queryFn: () => reportService.getTrends({
      days: dateRange,
      granularity: 'weekly',
      namespace: selectedNamespace || undefined
    }),
    enabled: selectedReport === 'progress'
  });

  // TODO: Replace with actual namespace comparison endpoint when available
  const { data: namespaceReport, isLoading: namespaceLoading } = useQuery({
    queryKey: ['namespace-report'],
    queryFn: () => reportService.getVulnerabilityReport({}),
    enabled: selectedReport === 'namespace'
  });

  const handleDownloadCSV = async () => {
    if (selectedReport === 'vulnerability') {
      try {
        const csvData = await reportService.downloadReportCSV('vulnerabilities', {
          ...getDateRange(),
          severity: selectedSeverities.length > 0 ? selectedSeverities : undefined,
          namespaces: selectedNamespaces.length > 0 ? selectedNamespaces : undefined
        });

        const blob = new Blob([csvData], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const namespacesSuffix = selectedNamespaces.length > 0 ? `-${selectedNamespaces.join('-')}` : '';
        a.download = `vulnerability-report${namespacesSuffix}-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } catch (error) {
        console.error('Failed to download CSV:', error);
      }
    }
  };

  const handleDownloadPDF = async () => {
    if (selectedReport === 'vulnerability' && vulnerabilityReport && typeof vulnerabilityReport !== 'string') {
      try {
        const pdf = new jsPDF();
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        let yPosition = 20;

        // Title
        pdf.setFontSize(16);
        pdf.setFont(undefined, 'bold');
        pdf.text('Vulnerability Report', pageWidth / 2, yPosition, { align: 'center' });
        yPosition += 15;

        // Report details
        pdf.setFontSize(12);
        pdf.setFont(undefined, 'normal');
        const reportDate = new Date().toLocaleDateString();
        pdf.text(`Generated: ${reportDate}`, 20, yPosition);
        yPosition += 10;

        pdf.text(`Total Vulnerabilities: ${(vulnerabilityReport as any).total_count || 0}`, 20, yPosition);
        yPosition += 10;

        if (selectedNamespaces.length > 0) {
          pdf.text(`Namespaces: ${selectedNamespaces.join(', ')}`, 20, yPosition);
          yPosition += 10;
        }

        if (selectedSeverities.length > 0) {
          pdf.text(`Severities: ${selectedSeverities.join(', ')}`, 20, yPosition);
          yPosition += 10;
        }

        yPosition += 10;

        // Vulnerabilities table
        const vulnerabilities = (vulnerabilityReport as any).vulnerabilities?.slice(0, 100) || []; // Limit to 100 for PDF

        vulnerabilities.forEach((vuln: any, index: number) => {
          // Check if we need a new page
          if (yPosition > pageHeight - 60) {
            pdf.addPage();
            yPosition = 20;
          }

          // Vulnerability header
          pdf.setFont(undefined, 'bold');
          pdf.setFontSize(11);
          pdf.text(`${index + 1}. ${vuln.cve_id} - ${vuln.severity}`, 20, yPosition);
          yPosition += 8;

          // Vulnerability details
          pdf.setFont(undefined, 'normal');
          pdf.setFontSize(9);

          if (vuln.title) {
            const titleLines = pdf.splitTextToSize(`Title: ${vuln.title}`, pageWidth - 40);
            pdf.text(titleLines, 25, yPosition);
            yPosition += titleLines.length * 5;
          }

          if (vuln.namespace) {
            pdf.text(`Namespace: ${vuln.namespace}`, 25, yPosition);
            yPosition += 5;
          }

          if (vuln.package_name) {
            const packageText = `Package: ${vuln.package_name}${vuln.package_version ? ` (${vuln.package_version})` : ''}`;
            pdf.text(packageText, 25, yPosition);
            yPosition += 5;
          }

          if (vuln.image_name) {
            const imageLines = pdf.splitTextToSize(`Image: ${vuln.image_name}`, pageWidth - 40);
            pdf.text(imageLines, 25, yPosition);
            yPosition += imageLines.length * 5;
          }

          if (vuln.workload_name) {
            pdf.text(`Workload: ${vuln.workload_name} (${vuln.workload_kind})`, 25, yPosition);
            yPosition += 5;
          }

          if (vuln.fixed_version) {
            pdf.text(`Fixed in: ${vuln.fixed_version}`, 25, yPosition);
            yPosition += 5;
          }

          yPosition += 8; // Space between vulnerabilities
        });

        // Footer note if more vulnerabilities exist
        if ((vulnerabilityReport as any).total_count > 100) {
          if (yPosition > pageHeight - 40) {
            pdf.addPage();
            yPosition = 20;
          }
          pdf.setFont(undefined, 'italic');
          pdf.text(`Note: Showing first 100 of ${(vulnerabilityReport as any).total_count} vulnerabilities. Export CSV for complete list.`, 20, yPosition);
        }

        // Generate filename
        const namespacesSuffix = selectedNamespaces.length > 0 ? `-${selectedNamespaces.join('-')}` : '';
        const filename = `vulnerability-report${namespacesSuffix}-${new Date().toISOString().split('T')[0]}.pdf`;

        // Save the PDF
        pdf.save(filename);
      } catch (error) {
        console.error('Failed to generate PDF:', error);
        alert('Failed to generate PDF. Please try again.');
      }
    }
  };


  const renderVulnerabilityReport = () => {
    if (vulnLoading) return <div>Loading vulnerability report...</div>;
    if (!vulnerabilityReport || typeof vulnerabilityReport === 'string') return <div>No data available</div>;

    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-lg font-semibold">Vulnerability Details</h3>
            <p className="text-gray-600">
              {(vulnerabilityReport as any).total_count || 0} vulnerabilities found
              {selectedNamespaces.length > 0 && (
                <span className="ml-2 text-blue-600">
                  in {selectedNamespaces.length} namespace{selectedNamespaces.length !== 1 ? 's' : ''}: {selectedNamespaces.join(', ')}
                </span>
              )}
            </p>
          </div>
          <div className="flex space-x-2">
            <Button onClick={handleDownloadCSV} variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
            <Button onClick={() => handleDownloadPDF()} variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Export PDF
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {(vulnerabilityReport as any).vulnerabilities?.slice(0, 50).map((vuln: any) => (
            <Card key={vuln.id}>
              <CardContent className="p-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <Badge className={SEVERITY_COLORS[vuln.severity as keyof typeof SEVERITY_COLORS]}>
                        {vuln.severity}
                      </Badge>
                      <div>
                        <h4 className="font-medium">{vuln.cve_id}</h4>
                        <p className="text-sm text-gray-600">{vuln.title}</p>
                      </div>
                    </div>
                    <div className="text-right text-sm text-gray-500">
                      <p className="font-medium">{vuln.namespace}</p>
                      <p>{formatRelativeTime(vuln.first_detected)}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                    <div>
                      <p className="text-sm text-gray-700">
                        <span className="font-medium">Package:</span> {vuln.package_name}
                        {vuln.package_version && ` (${vuln.package_version})`}
                      </p>
                      {vuln.workload_name && (
                        <p className="text-sm text-gray-700">
                          <span className="font-medium">Workload:</span> {vuln.workload_name} ({vuln.workload_kind})
                        </p>
                      )}
                    </div>
                    <div>
                      {vuln.image_name && (
                        <p className="text-sm text-gray-700">
                          <span className="font-medium">Image:</span> <span className="font-mono">{vuln.image_name}{vuln.image_tag && `:${vuln.image_tag}`}</span>
                        </p>
                      )}
                      {vuln.fixed_version && (
                        <p className="text-sm text-green-700">
                          <span className="font-medium">Fixed in:</span> {vuln.fixed_version}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {(vulnerabilityReport as any).vulnerabilities?.length > 50 && (
            <Card>
              <CardContent className="p-4 text-center">
                <p className="text-gray-600">
                  Showing first 50 of {(vulnerabilityReport as any).total_count} vulnerabilities.
                  <span className="text-blue-600 ml-1">Export CSV/PDF for complete list.</span>
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  };

  const renderProgressReport = () => {
    if (progressLoading) return <div>Loading progress report...</div>;
    if (!progressReport || typeof progressReport === 'string') return <div>No data available</div>;

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Team Progress Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {(progressReport as any).summary?.resolved_count || 0}
                </div>
                <div className="text-sm text-gray-600">Resolved This Period</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">
                  {(progressReport as any).summary?.new_critical || 0}
                </div>
                <div className="text-sm text-gray-600">New Critical CVEs</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {(progressReport as any).summary?.total_open || 0}
                </div>
                <div className="text-sm text-gray-600">Total Open</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {(progressReport as any).summary?.total_scans || 0}
                </div>
                <div className="text-sm text-gray-600">Scans Completed</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Weekly Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(progressReport as any).trends?.slice(0, 4).map((week: any, index: number) => (
                <div key={index} className="flex justify-between items-center p-3 bg-gray-50 rounded">
                  <div>
                    <p className="font-medium">{formatDate(week.period)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{week.total_vulnerabilities} total</p>
                    <p className="text-sm text-red-600">{week.critical_count} critical</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  const renderCurrentReport = () => {
    switch (selectedReport) {
      case 'vulnerability':
        return renderVulnerabilityReport();
      case 'progress':
        return renderProgressReport();
      case 'namespace':
        return namespaceLoading ? <div>Loading namespace summary...</div> : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(namespaceReport as any)?.namespace_comparison?.map((ns: any) => (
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
                        <span>Active Vulnerabilities</span>
                        <span className="font-semibold">{ns.total_vulnerabilities}</span>
                      </div>
                      {ns.resolved_vulnerabilities > 0 && (
                        <div className="flex justify-between">
                          <span>Resolved</span>
                          <span className="font-semibold text-green-600">{ns.resolved_vulnerabilities}</span>
                        </div>
                      )}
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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

            {selectedReport === 'vulnerability' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Namespaces (Click to select/deselect)
                  </label>
                  <div className="w-full border border-gray-300 rounded-md max-h-32 overflow-y-auto bg-white">
                    {availableNamespaces.map((namespace) => (
                      <div
                        key={namespace}
                        className={`px-3 py-2 cursor-pointer hover:bg-gray-100 border-b border-gray-100 last:border-b-0 ${
                          selectedNamespaces.includes(namespace) ? 'bg-blue-50 text-blue-700 font-medium' : ''
                        }`}
                        onClick={() => {
                          if (selectedNamespaces.includes(namespace)) {
                            setSelectedNamespaces(selectedNamespaces.filter(ns => ns !== namespace));
                          } else {
                            setSelectedNamespaces([...selectedNamespaces, namespace]);
                          }
                        }}
                      >
                        {namespace}
                        {selectedNamespaces.includes(namespace) && (
                          <span className="float-right text-blue-600">✓</span>
                        )}
                      </div>
                    ))}
                  </div>
                  {selectedNamespaces.length > 0 && (
                    <div className="mt-1 text-xs text-gray-600">
                      Selected: {selectedNamespaces.join(', ')}
                    </div>
                  )}
                </div>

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
              </>
            )}

            {selectedReport !== 'vulnerability' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Single Namespace (Optional)
                </label>
                <input
                  type="text"
                  value={selectedNamespace}
                  onChange={(e) => setSelectedNamespace(e.target.value)}
                  placeholder="All namespaces"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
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