import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock, CheckCircle, User, Calendar, MessageSquare } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import apiService from '../services/api';
import { formatRelativeTime } from '../utils';

const ESCALATION_LEVELS = {
  1: { label: 'Manager', color: 'bg-orange-500' },
  2: { label: 'Senior Management', color: 'bg-red-500' },
  3: { label: 'C-Level', color: 'bg-purple-600' }
};

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 bg-red-50 border-red-200',
  HIGH: 'text-orange-600 bg-orange-50 border-orange-200',
  MEDIUM: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  LOW: 'text-blue-600 bg-blue-50 border-blue-200',
  UNKNOWN: 'text-gray-600 bg-gray-50 border-gray-200'
};

export function Escalations() {
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');

  const { data: escalations, isLoading, error, refetch } = useQuery({
    queryKey: ['escalations'],
    queryFn: () => apiService.getEscalations(),
    refetchInterval: 30000
  });

  const handleStatusUpdate = async (escalationId: number, newStatus: 'acknowledged' | 'resolved') => {
    try {
      await apiService.updateEscalation(escalationId, { status: newStatus });
      refetch();
    } catch (error) {
      console.error('Failed to update escalation status:', error);
    }
  };

  const filteredEscalations = escalations?.filter(escalation => {
    if (selectedStatus !== 'all' && escalation.status !== selectedStatus) {
      return false;
    }
    if (selectedLevel !== 'all' && escalation.escalation_level.toString() !== selectedLevel) {
      return false;
    }
    return true;
  }) || [];

  const statusCounts = escalations?.reduce((acc, escalation) => {
    acc[escalation.status] = (acc[escalation.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>) || {};

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Failed to load escalations</h3>
          <p className="text-gray-500 mb-4">There was an error loading the escalations data.</p>
          <Button onClick={() => refetch()}>Try Again</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Escalations</h1>
          <p className="text-gray-600">Manage vulnerability escalations requiring attention</p>
        </div>
      </div>

      {/* Status Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-2xl font-bold text-orange-600">{statusCounts.pending || 0}</p>
              </div>
              <Clock className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Acknowledged</p>
                <p className="text-2xl font-bold text-blue-600">{statusCounts.acknowledged || 0}</p>
              </div>
              <User className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-600">Resolved</p>
                <p className="text-2xl font-bold text-green-600">{statusCounts.resolved || 0}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center space-x-2">
              <label className="text-sm font-medium text-gray-700">Status:</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-1 border border-gray-300 rounded-md text-sm"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <label className="text-sm font-medium text-gray-700">Level:</label>
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="px-3 py-1 border border-gray-300 rounded-md text-sm"
              >
                <option value="all">All Levels</option>
                <option value="1">Level 1 (Manager)</option>
                <option value="2">Level 2 (Senior Management)</option>
                <option value="3">Level 3 (C-Level)</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Escalations List */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-20 bg-gray-200 rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredEscalations.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No escalations found</h3>
            <p className="text-gray-500">
              {escalations?.length === 0
                ? "No escalations have been created yet."
                : "No escalations match the current filters."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredEscalations.map((escalation) => (
            <Card key={escalation.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="flex-1 space-y-3">
                    {/* Header Row */}
                    <div className="flex items-center space-x-4">
                      <Badge
                        variant={
                          escalation.vulnerability?.severity === 'CRITICAL' ? 'error' :
                          escalation.vulnerability?.severity === 'HIGH' ? 'warning' : 'default'
                        }
                        className={SEVERITY_COLORS[escalation.vulnerability?.severity || 'UNKNOWN']}
                      >
                        {escalation.vulnerability?.severity}
                      </Badge>

                      <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium text-white ${ESCALATION_LEVELS[escalation.escalation_level as keyof typeof ESCALATION_LEVELS]?.color}`}>
                        Level {escalation.escalation_level} - {ESCALATION_LEVELS[escalation.escalation_level as keyof typeof ESCALATION_LEVELS]?.label}
                      </div>

                      <Badge
                        variant={
                          escalation.status === 'resolved' ? 'success' :
                          escalation.status === 'acknowledged' ? 'default' : 'warning'
                        }
                      >
                        {escalation.status}
                      </Badge>
                    </div>

                    {/* Vulnerability Info */}
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-gray-900">
                          {escalation.vulnerability?.cve_id}
                        </span>
                        <span className="text-gray-600">
                          {escalation.vulnerability?.package_name}
                        </span>
                      </div>

                      {escalation.vulnerability?.title && (
                        <p className="text-sm text-gray-700">
                          {escalation.vulnerability.title}
                        </p>
                      )}
                    </div>

                    {/* Escalation Details */}
                    <div className="flex items-center space-x-6 text-sm text-gray-500">
                      {escalation.escalated_by && (
                        <div className="flex items-center space-x-1">
                          <User className="h-4 w-4" />
                          <span>Escalated by {escalation.escalated_by}</span>
                        </div>
                      )}

                      <div className="flex items-center space-x-1">
                        <Calendar className="h-4 w-4" />
                        <span>{formatRelativeTime(escalation.escalated_at)}</span>
                      </div>
                    </div>

                    {/* Reason */}
                    {escalation.reason && (
                      <div className="flex items-start space-x-2">
                        <MessageSquare className="h-4 w-4 text-gray-400 mt-0.5" />
                        <p className="text-sm text-gray-700">{escalation.reason}</p>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col space-y-2">
                    {escalation.status === 'pending' && (
                      <Button
                        size="sm"
                        onClick={() => handleStatusUpdate(escalation.id, 'acknowledged')}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        Acknowledge
                      </Button>
                    )}

                    {escalation.status === 'acknowledged' && (
                      <Button
                        size="sm"
                        onClick={() => handleStatusUpdate(escalation.id, 'resolved')}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        Resolve
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(`/vulnerabilities/${escalation.vulnerability_id}`, '_blank')}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}