import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  CheckCircle2,
  X,
  FileText,
  Target,
  Flag,
  Play,
  ExternalLink
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import apiService from '../services/api';
import { formatDate, formatRelativeTime } from '../utils';
import { TriageSession, TriagePreparation, TriageBulkPlan, Vulnerability } from '../types';

const STATUS_COLORS = {
  PREPARING: 'text-blue-600 bg-blue-50 border-blue-200',
  ACTIVE: 'text-green-600 bg-green-50 border-green-200',
  COMPLETED: 'text-gray-600 bg-gray-50 border-gray-200',
  CANCELLED: 'text-red-600 bg-red-50 border-red-200'
};

const PRIORITY_COLORS = {
  critical: 'text-red-600 bg-red-50 border-red-200',
  high: 'text-orange-600 bg-orange-50 border-orange-200',
  medium: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  low: 'text-blue-600 bg-blue-50 border-blue-200'
};

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 bg-red-50 border-red-200',
  HIGH: 'text-orange-600 bg-orange-50 border-orange-200',
  MEDIUM: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  LOW: 'text-blue-600 bg-blue-50 border-blue-200',
  UNKNOWN: 'text-gray-600 bg-gray-50 border-gray-200'
};

export function Triage() {
  const [currentSession, setCurrentSession] = useState<TriageSession | null>(null);
  const [selectedDays, setSelectedDays] = useState(7);
  const [selectedNamespace, setSelectedNamespace] = useState('');
  const [prepLead, setPrepLead] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [sessionNotes] = useState('');
  const [attendees, setAttendees] = useState<string[]>(['']);

  const queryClient = useQueryClient();

  // Get all triage sessions
  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['enhanced-triage-sessions'],
    queryFn: () => apiService.getTriageSessions()
  });

  // Get vulnerabilities for preparation
  const { data: triageReport, isLoading: reportLoading } = useQuery({
    queryKey: ['triage-report', selectedDays, selectedNamespace],
    queryFn: () => apiService.getTriageReport(selectedDays, selectedNamespace || undefined),
    enabled: !currentSession
  });

  // Get preparations for current session
  const { data: preparations, isLoading: preparationsLoading } = useQuery({
    queryKey: ['triage-preparations', currentSession?.id],
    queryFn: () => apiService.getTriagePreparations(currentSession!.id),
    enabled: !!currentSession && currentSession.status === 'PREPARING'
  });

  // Get bulk plans for current session
  const { data: bulkPlans, isLoading: bulkPlansLoading } = useQuery({
    queryKey: ['triage-bulk-plans', currentSession?.id],
    queryFn: () => apiService.getTriageBulkPlans(currentSession!.id),
    enabled: !!currentSession
  });

  // Get session metrics
  const { data: sessionMetrics } = useQuery({
    queryKey: ['triage-session-metrics', currentSession?.id],
    queryFn: () => apiService.getTriageSessionMetrics(currentSession!.id),
    enabled: !!currentSession && currentSession.status !== 'PREPARING'
  });

  // Create new session mutation
  const createSessionMutation = useMutation({
    mutationFn: (sessionData: {
      session_date: string;
      status: string;
      prep_lead?: string;
      prep_notes?: string;
      attendees?: string[];
      notes?: string;
    }) => apiService.createTriageSession(sessionData),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['enhanced-triage-sessions'] });
      // Fetch the created session
      apiService.getTriageSessionById(data.id).then(session => {
        setCurrentSession(session);
      });
    }
  });

  // Update session status mutation
  const updateSessionStatusMutation = useMutation({
    mutationFn: ({ sessionId, status, user }: { sessionId: number; status: string; user?: string }) =>
      apiService.updateTriageSessionStatus(sessionId, status, user),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enhanced-triage-sessions'] });
      if (currentSession) {
        apiService.getTriageSessionById(currentSession.id).then(session => {
          setCurrentSession(session);
        });
      }
    }
  });

  // Create preparation mutation
  const createPreparationMutation = useMutation({
    mutationFn: (prepData: {
      session_id: number;
      vulnerability_id: number;
      prep_status?: string;
      prep_notes?: string;
      preliminary_decision?: string;
      priority_flag?: string;
      prep_by: string;
    }) => apiService.createTriagePreparation(prepData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triage-preparations'] });
    }
  });

  // Create bulk plan mutation
  const createBulkPlanMutation = useMutation({
    mutationFn: (planData: {
      session_id: number;
      name: string;
      description?: string;
      filters: any;
      action: string;
      metadata?: any;
    }) => apiService.createTriageBulkPlan(planData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triage-bulk-plans'] });
    }
  });

  const startNewSession = () => {
    const sessionData = {
      session_date: new Date().toISOString().split('T')[0],
      status: 'PREPARING',
      prep_lead: prepLead,
      prep_notes: prepNotes,
      attendees: attendees.filter(a => a.trim()),
      notes: sessionNotes
    };
    createSessionMutation.mutate(sessionData);
  };

  const transitionToActive = () => {
    if (currentSession) {
      updateSessionStatusMutation.mutate({
        sessionId: currentSession.id,
        status: 'ACTIVE',
        user: prepLead || 'unknown'
      });
    }
  };

  const completeSession = () => {
    if (currentSession) {
      updateSessionStatusMutation.mutate({
        sessionId: currentSession.id,
        status: 'COMPLETED'
      });
    }
  };

  const addPreparationEntry = (vulnerability: Vulnerability, priority: string, decision?: string, notes?: string) => {
    if (!currentSession) return;

    createPreparationMutation.mutate({
      session_id: currentSession.id,
      vulnerability_id: vulnerability.id,
      prep_status: decision ? 'reviewed' : 'flagged',
      prep_notes: notes,
      preliminary_decision: decision,
      priority_flag: priority,
      prep_by: prepLead || 'unknown'
    });
  };

  const createBulkPlan = (name: string, filters: any, action: string, description?: string) => {
    if (!currentSession) return;

    createBulkPlanMutation.mutate({
      session_id: currentSession.id,
      name,
      description,
      filters,
      action,
      metadata: { reason: description }
    });
  };

  // Render session overview
  const renderSessionOverview = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Enhanced Triage Sessions</h2>
        <Button onClick={() => setCurrentSession(null)} disabled={!currentSession}>
          <Plus className="w-4 h-4 mr-2" />
          New Session
        </Button>
      </div>

      {!currentSession && (
        <Card>
          <CardHeader>
            <CardTitle>Start New Triage Session</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Preparation Lead
              </label>
              <input
                type="text"
                value={prepLead}
                onChange={(e) => setPrepLead(e.target.value)}
                placeholder="your.email@company.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Preparation Notes
              </label>
              <textarea
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                placeholder="Initial notes for the preparation phase..."
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Team Attendees (for later session)
              </label>
              {attendees.map((attendee, index) => (
                <div key={index} className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={attendee}
                    onChange={(e) => {
                      const newAttendees = [...attendees];
                      newAttendees[index] = e.target.value;
                      setAttendees(newAttendees);
                    }}
                    placeholder="team.member@company.com"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {attendees.length > 1 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAttendees(attendees.filter((_, i) => i !== index))}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAttendees([...attendees, ''])}
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Attendee
              </Button>
            </div>

            <Button
              onClick={startNewSession}
              disabled={!prepLead.trim() || createSessionMutation.isPending}
              className="w-full"
            >
              {createSessionMutation.isPending ? 'Creating...' : 'Start Preparation Phase'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Current Session Status */}
      {currentSession && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Current Session
              <Badge className={STATUS_COLORS[currentSession.status]}>
                {currentSession.status}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-600">Session Date</p>
                <p className="font-medium">{formatDate(currentSession.session_date)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Prep Lead</p>
                <p className="font-medium">{currentSession.prep_lead || 'Not set'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Progress</p>
                <p className="font-medium">
                  {currentSession.vulnerabilities_reviewed} reviewed, {currentSession.vulnerabilities_flagged} flagged
                </p>
              </div>
            </div>

            <div className="flex gap-2 mt-4">
              {currentSession.status === 'PREPARING' && (
                <Button
                  onClick={transitionToActive}
                  disabled={updateSessionStatusMutation.isPending}
                >
                  <Play className="w-4 h-4 mr-2" />
                  Start Team Session
                </Button>
              )}
              {currentSession.status === 'ACTIVE' && (
                <Button
                  onClick={completeSession}
                  disabled={updateSessionStatusMutation.isPending}
                >
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Complete Session
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => setCurrentSession(null)}
              >
                Back to Overview
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Sessions */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          {sessionsLoading ? (
            <p>Loading sessions...</p>
          ) : sessions && sessions.length > 0 ? (
            <div className="space-y-3">
              {sessions.slice(0, 5).map((session: TriageSession) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-3 border rounded-lg cursor-pointer hover:bg-gray-50"
                  onClick={() => setCurrentSession(session)}
                >
                  <div className="flex items-center gap-3">
                    <Badge className={STATUS_COLORS[session.status]}>
                      {session.status}
                    </Badge>
                    <div>
                      <p className="font-medium">{formatDate(session.session_date)}</p>
                      <p className="text-sm text-gray-600">
                        {session.prep_lead || 'No prep lead'} • {session.decisions_count || 0} decisions
                      </p>
                    </div>
                  </div>
                  <div className="text-sm text-gray-500">
                    {formatRelativeTime(session.created_at)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">No sessions yet. Start your first triage session!</p>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // Render preparation phase
  const renderPreparationPhase = () => (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" onClick={() => setCurrentSession(null)}>
          ← Back
        </Button>
        <h2 className="text-2xl font-bold">Preparation Phase</h2>
        <Badge className={STATUS_COLORS[currentSession!.status]}>
          {currentSession!.status}
        </Badge>
      </div>

      {/* Preparation Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Vulnerabilities for Review</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex gap-4">
                <select
                  value={selectedDays}
                  onChange={(e) => setSelectedDays(Number(e.target.value))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={7}>Last 7 days</option>
                  <option value={14}>Last 14 days</option>
                  <option value={30}>Last 30 days</option>
                </select>
                <input
                  type="text"
                  value={selectedNamespace}
                  onChange={(e) => setSelectedNamespace(e.target.value)}
                  placeholder="Filter by namespace..."
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {reportLoading ? (
                <p>Loading vulnerabilities...</p>
              ) : triageReport ? (
                <div className="space-y-4">
                  {triageReport.new_cves.map((vuln: Vulnerability) => (
                    <div key={vuln.id} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Badge className={SEVERITY_COLORS[vuln.severity]}>
                            {vuln.severity}
                          </Badge>
                          <span className="font-medium">{vuln.cve_id}</span>
                          <span className="text-gray-600">{vuln.package_name}</span>
                          {vuln.package_version && (
                            <span className="text-sm text-gray-500">v{vuln.package_version}</span>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {vuln.primary_url && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => window.open(vuln.primary_url, '_blank')}
                            >
                              <ExternalLink className="w-4 h-4 mr-1" />
                              View CVE
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addPreparationEntry(vuln, 'high', 'escalate', 'Needs immediate attention')}
                          >
                            <Flag className="w-4 h-4 mr-1" />
                            Flag High Priority
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addPreparationEntry(vuln, 'medium', 'accept_risk', 'Can be bulk processed')}
                          >
                            <Target className="w-4 h-4 mr-1" />
                            Mark for Bulk
                          </Button>
                        </div>
                      </div>

                      {/* CVE Details */}
                      <div className="space-y-2">
                        <p className="text-sm text-gray-600">{vuln.title}</p>
                        {vuln.description && (
                          <p className="text-xs text-gray-500 leading-relaxed">{vuln.description}</p>
                        )}
                      </div>

                      {/* Affected Images/Workloads */}
                      {vuln.workloads && vuln.workloads.length > 0 && (
                        <div className="border-t pt-3 mt-3">
                          <p className="text-sm font-medium text-gray-700 mb-2">Affected Images:</p>
                          <div className="space-y-1">
                            {vuln.workloads.slice(0, 3).map((workload) => (
                              <div key={workload.id} className="flex items-center gap-2 text-xs">
                                <Badge variant="outline" className="text-xs">
                                  {workload.namespace}
                                </Badge>
                                <span className="text-gray-600">{workload.name}</span>
                                {workload.image_name && (
                                  <span className="text-gray-500 font-mono">
                                    {workload.image_name.split('/').pop()?.split(':')[0]}
                                  </span>
                                )}
                              </div>
                            ))}
                            {vuln.workloads.length > 3 && (
                              <p className="text-xs text-gray-500">
                                +{vuln.workloads.length - 3} more workloads
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Metadata */}
                      <div className="flex items-center justify-between text-xs text-gray-500 border-t pt-2">
                        <span>
                          Affects {vuln.affected_workloads} workload(s) • First detected {formatRelativeTime(vuln.first_detected)}
                        </span>
                        {vuln.fixed_version && (
                          <span className="text-green-600">Fixed in: {vuln.fixed_version}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">No vulnerabilities found for the selected criteria.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Preparation Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Preparation Summary</CardTitle>
            </CardHeader>
            <CardContent>
              {preparationsLoading ? (
                <p>Loading preparations...</p>
              ) : preparations && preparations.length > 0 ? (
                <div className="space-y-3">
                  {Object.entries(
                    preparations.reduce((acc: any, prep: TriagePreparation) => {
                      acc[prep.priority_flag] = (acc[prep.priority_flag] || 0) + 1;
                      return acc;
                    }, {})
                  ).map(([priority, count]) => (
                    <div key={priority} className="flex items-center justify-between">
                      <Badge className={PRIORITY_COLORS[priority as keyof typeof PRIORITY_COLORS]}>
                        {priority.toUpperCase()}
                      </Badge>
                      <span className="font-medium">{count as number}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">No preparations yet.</p>
              )}
            </CardContent>
          </Card>

          {/* Session Transition */}
          {currentSession?.status === 'PREPARING' && (
            <Card>
              <CardHeader>
                <CardTitle>Ready for Triage Session?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-gray-600">
                  Once you've completed the preparation phase, you can start the active triage session with your team.
                </p>
                <Button
                  onClick={() => updateSessionStatusMutation.mutate({
                    sessionId: currentSession.id,
                    status: 'ACTIVE',
                    user: currentSession.prep_lead || 'system'
                  })}
                  disabled={updateSessionStatusMutation.isPending}
                  className="w-full"
                >
                  <Play className="w-4 h-4 mr-2" />
                  Start Active Triage Session
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Quick Bulk Plan Creator */}
          <Card>
            <CardHeader>
              <CardTitle>Create Bulk Plan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="sm"
                className="w-full"
                onClick={() => createBulkPlan(
                  'Accept MEDIUM in dev environments',
                  { severity: ['MEDIUM'], namespace: ['dev', 'staging'] },
                  'accept_risk',
                  'Development environments have acceptable risk tolerance'
                )}
              >
                Accept MEDIUM in dev/staging
              </Button>
              <Button
                size="sm"
                className="w-full"
                onClick={() => createBulkPlan(
                  'False positive LOW vulnerabilities',
                  { severity: ['LOW'] },
                  'false_positive',
                  'Bulk mark LOW severity as false positives after review'
                )}
              >
                Mark LOW as false positive
              </Button>
              <Button
                size="sm"
                className="w-full"
                onClick={() => createBulkPlan(
                  'Escalate CRITICAL vulnerabilities',
                  { severity: ['CRITICAL'] },
                  'escalate',
                  'All critical vulnerabilities require immediate escalation'
                )}
              >
                Escalate all CRITICAL
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  // Main render
  return (
    <div className="space-y-6">
      {!currentSession ? (
        renderSessionOverview()
      ) : currentSession.status === 'PREPARING' ? (
        renderPreparationPhase()
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="outline" onClick={() => setCurrentSession(null)}>
              ← Back
            </Button>
            <h2 className="text-2xl font-bold">
              {currentSession.status === 'ACTIVE' ? 'Active Session' : 'Completed Session'}
            </h2>
            <Badge className={STATUS_COLORS[currentSession.status]}>
              {currentSession.status}
            </Badge>
          </div>

          {/* Session metrics and bulk plans */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Session Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                {sessionMetrics ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-gray-600">Total Vulnerabilities</p>
                      <p className="text-2xl font-bold">{sessionMetrics.total_vulnerabilities}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Decisions Made</p>
                      <p className="text-2xl font-bold">{sessionMetrics.decisions_made}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Bulk Operations</p>
                      <p className="text-2xl font-bold">{sessionMetrics.bulk_operations_count}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Efficiency Score</p>
                      <p className="text-2xl font-bold">
                        {sessionMetrics.efficiency_score?.toFixed(2) || '0.00'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p>Loading metrics...</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bulk Plans</CardTitle>
              </CardHeader>
              <CardContent>
                {bulkPlansLoading ? (
                  <p>Loading bulk plans...</p>
                ) : bulkPlans && bulkPlans.length > 0 ? (
                  <div className="space-y-3">
                    {bulkPlans.map((plan: TriageBulkPlan) => (
                      <div key={plan.id} className="border rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-medium">{plan.name}</h4>
                          <Badge variant="default">{plan.status}</Badge>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">{plan.description}</p>
                        <div className="flex justify-between text-xs text-gray-500">
                          <span>Action: {plan.action}</span>
                          <span>Count: {plan.actual_count || plan.estimated_count}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">No bulk plans created.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}