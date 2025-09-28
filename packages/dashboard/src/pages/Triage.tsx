import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Users,
  Plus,
  AlertTriangle,
  Clock,
  CheckCircle2,
  X,
  Save
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import apiService from '../services/api';
import { formatDate, formatRelativeTime } from '../utils';
import { TriageSession } from '../types';

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 bg-red-50 border-red-200',
  HIGH: 'text-orange-600 bg-orange-50 border-orange-200',
  MEDIUM: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  LOW: 'text-blue-600 bg-blue-50 border-blue-200',
  UNKNOWN: 'text-gray-600 bg-gray-50 border-gray-200'
};

export function Triage() {
  const [view, setView] = useState<'prepare' | 'session' | 'history'>('prepare');
  const [selectedDays, setSelectedDays] = useState(7);
  const [selectedNamespace, setSelectedNamespace] = useState('');
  const [currentSession, setCurrentSession] = useState<TriageSession | null>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [attendees, setAttendees] = useState<string[]>(['']);
  const [triageDecisions, setTriageDecisions] = useState<Record<number, string>>({});
  const [assignmentData, setAssignmentData] = useState<Record<number, { assigned_to?: string; target_date?: string; notes?: string }>>({});

  const queryClient = useQueryClient();

  const { data: triageReport, isLoading: reportLoading } = useQuery({
    queryKey: ['triage-report', selectedDays, selectedNamespace],
    queryFn: () => apiService.getTriageReport(selectedDays, selectedNamespace || undefined),
    enabled: view === 'prepare'
  });

  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['triage-sessions'],
    queryFn: () => apiService.getTriageSessions(),
    enabled: view === 'history'
  });

  // Get vulnerabilities for active session
  const { data: sessionTriageReport, isLoading: sessionDataLoading } = useQuery({
    queryKey: ['session-triage-data', selectedDays, selectedNamespace],
    queryFn: () => apiService.getTriageReport(selectedDays, selectedNamespace || undefined),
    enabled: view === 'session' && !!currentSession
  });

  const createSessionMutation = useMutation({
    mutationFn: (sessionData: { session_date: string; attendees: string[]; notes?: string }) =>
      apiService.createTriageSession(sessionData),
    onSuccess: (data) => {
      setCurrentSession({
        id: data.id,
        session_date: new Date().toISOString(),
        attendees,
        status: 'active',
        notes: sessionNotes,
        created_at: new Date().toISOString()
      });
      setView('session');
      queryClient.invalidateQueries({ queryKey: ['triage-sessions'] });
    }
  });


  const completeSessionMutation = useMutation({
    mutationFn: (sessionId: number) =>
      apiService.updateTriageSession(sessionId, { status: 'completed' }),
    onSuccess: () => {
      setView('history');
      setCurrentSession(null);
      queryClient.invalidateQueries({ queryKey: ['triage-sessions'] });
    }
  });

  const makeDecisionMutation = useMutation({
    mutationFn: (decisionData: {
      session_id: number;
      vulnerability_id: number;
      decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
      assigned_to?: string;
      target_date?: string;
      notes?: string;
    }) => apiService.createTriageDecision(decisionData),
    onSuccess: (_, variables) => {
      // Mark decision as made locally
      setTriageDecisions(prev => ({ ...prev, [variables.vulnerability_id]: variables.decision }));
    }
  });

  const handleStartSession = () => {
    const filteredAttendees = attendees.filter(a => a.trim());
    createSessionMutation.mutate({
      session_date: new Date().toISOString(),
      attendees: filteredAttendees,
      notes: sessionNotes
    });
  };

  const handleCompleteSession = () => {
    if (currentSession) {
      completeSessionMutation.mutate(currentSession.id);
    }
  };

  if (view === 'prepare') {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Triage Meeting Preparation</h1>
            <p className="text-gray-600">Generate and review triage report for your IT-SEC meeting</p>
          </div>
          <div className="flex space-x-2">
            <Button
              variant="outline"
              onClick={() => setView('history')}
            >
              View History
            </Button>
          </div>
        </div>

        {/* Report Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Report Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Time Range
                </label>
                <select
                  value={selectedDays}
                  onChange={(e) => setSelectedDays(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value={7}>Last 7 days</option>
                  <option value={14}>Last 14 days</option>
                  <option value={30}>Last 30 days</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Namespace Filter
                </label>
                <input
                  type="text"
                  value={selectedNamespace}
                  onChange={(e) => setSelectedNamespace(e.target.value)}
                  placeholder="All namespaces"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Report Summary */}
        {reportLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-16 bg-gray-200 rounded"></div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : triageReport && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-600">New CVEs</p>
                      <p className="text-2xl font-bold text-blue-600">{triageReport.summary.new_cves_count}</p>
                    </div>
                    <AlertTriangle className="h-8 w-8 text-blue-500" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-600">Overdue Resolutions</p>
                      <p className="text-2xl font-bold text-orange-600">{triageReport.summary.overdue_resolutions_count}</p>
                    </div>
                    <Clock className="h-8 w-8 text-orange-500" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-600">Active Escalations</p>
                      <p className="text-2xl font-bold text-red-600">{triageReport.summary.active_escalations_count}</p>
                    </div>
                    <Users className="h-8 w-8 text-red-500" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <div className="flex items-center">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-600">Critical Items</p>
                      <p className="text-2xl font-bold text-purple-600">{triageReport.summary.critical_count}</p>
                    </div>
                    <AlertTriangle className="h-8 w-8 text-purple-500" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Meeting Setup */}
            <Card>
              <CardHeader>
                <CardTitle>Start Triage Session</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Attendees
                  </label>
                  {attendees.map((attendee, index) => (
                    <div key={index} className="flex space-x-2 mb-2">
                      <input
                        type="text"
                        value={attendee}
                        onChange={(e) => {
                          const newAttendees = [...attendees];
                          newAttendees[index] = e.target.value;
                          setAttendees(newAttendees);
                        }}
                        placeholder="Email or name"
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
                      />
                      {index > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setAttendees(attendees.filter((_, i) => i !== index))}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAttendees([...attendees, ''])}
                    className="mt-2"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Attendee
                  </Button>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Session Notes
                  </label>
                  <textarea
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    placeholder="Meeting agenda, special considerations..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    rows={3}
                  />
                </div>

                <Button
                  onClick={handleStartSession}
                  loading={createSessionMutation.isPending}
                  className="w-full"
                >
                  <Calendar className="h-4 w-4 mr-2" />
                  Start Triage Session
                </Button>
              </CardContent>
            </Card>

            {/* Preview Items to Review */}
            {(triageReport.new_cves.length > 0 || triageReport.overdue_resolutions.length > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle>Items to Review in Session</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {triageReport.new_cves.length > 0 && (
                      <div>
                        <h4 className="font-medium text-gray-900 mb-2">New CVEs ({triageReport.new_cves.length})</h4>
                        <div className="space-y-2">
                          {triageReport.new_cves.slice(0, 5).map((cve) => (
                            <div key={cve.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                              <div className="flex items-center space-x-3">
                                <Badge className={SEVERITY_COLORS[cve.severity]}>
                                  {cve.severity}
                                </Badge>
                                <span className="font-medium">{cve.cve_id}</span>
                                <span className="text-gray-600">{cve.package_name}</span>
                              </div>
                              <span className="text-sm text-gray-500">
                                {cve.affected_workloads} workload{cve.affected_workloads !== 1 ? 's' : ''}
                              </span>
                            </div>
                          ))}
                          {triageReport.new_cves.length > 5 && (
                            <p className="text-sm text-gray-500">
                              +{triageReport.new_cves.length - 5} more items...
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {triageReport.overdue_resolutions.length > 0 && (
                      <div>
                        <h4 className="font-medium text-gray-900 mb-2">Overdue Resolutions ({triageReport.overdue_resolutions.length})</h4>
                        <div className="space-y-2">
                          {triageReport.overdue_resolutions.slice(0, 3).map((item) => (
                            <div key={item.id} className="flex items-center justify-between p-2 bg-orange-50 rounded">
                              <div className="flex items-center space-x-3">
                                <Badge className={SEVERITY_COLORS[item.severity]}>
                                  {item.severity}
                                </Badge>
                                <span className="font-medium">{item.cve_id}</span>
                                <span className="text-gray-600">{item.package_name}</span>
                              </div>
                              <span className="text-sm text-orange-600">
                                Overdue
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    );
  }

  if (view === 'history') {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Triage Session History</h1>
            <p className="text-gray-600">Review past triage sessions and decisions</p>
          </div>
          <Button onClick={() => setView('prepare')}>
            <Plus className="h-4 w-4 mr-2" />
            New Session
          </Button>
        </div>

        {sessionsLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-16 bg-gray-200 rounded"></div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {sessions?.map((session) => (
              <Card key={session.id}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-4 mb-2">
                        <h3 className="text-lg font-semibold">
                          Triage Session - {formatDate(session.session_date)}
                        </h3>
                        <Badge
                          variant={
                            session.status === 'completed' ? 'success' :
                            session.status === 'active' ? 'default' : 'default'
                          }
                        >
                          {session.status}
                        </Badge>
                      </div>
                      <div className="flex items-center space-x-6 text-sm text-gray-500 mb-3">
                        <span className="flex items-center space-x-1">
                          <Users className="h-4 w-4" />
                          <span>{session.attendees.length} attendees</span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{session.decisions_count || 0} decisions</span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <Calendar className="h-4 w-4" />
                          <span>{formatRelativeTime(session.created_at)}</span>
                        </span>
                      </div>
                      {session.notes && (
                        <p className="text-gray-700 text-sm">{session.notes}</p>
                      )}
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

  const handleMakeDecision = async (vulnerabilityId: number, decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive') => {
    if (!currentSession) return;

    const assignmentInfo = assignmentData[vulnerabilityId] || {};

    await makeDecisionMutation.mutateAsync({
      session_id: currentSession.id,
      vulnerability_id: vulnerabilityId,
      decision,
      assigned_to: decision === 'remediate' ? assignmentInfo.assigned_to : undefined,
      target_date: decision === 'remediate' ? assignmentInfo.target_date : undefined,
      notes: assignmentInfo.notes
    });
  };

  const updateAssignmentData = (vulnerabilityId: number, field: string, value: string) => {
    setAssignmentData(prev => ({
      ...prev,
      [vulnerabilityId]: {
        ...prev[vulnerabilityId],
        [field]: value
      }
    }));
  };

  const allVulnerabilities = sessionTriageReport ? [
    ...sessionTriageReport.new_cves,
    ...sessionTriageReport.overdue_resolutions
  ] : [];

  const totalVulnerabilities = allVulnerabilities.length;
  const triageCount = Object.keys(triageDecisions).length;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Active Triage Session</h1>
          <p className="text-gray-600">Session started {formatRelativeTime(currentSession?.created_at || '')}</p>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" onClick={() => setCurrentSession(null)}>
            <X className="h-4 w-4 mr-2" />
            Cancel Session
          </Button>
          <Button onClick={handleCompleteSession} loading={completeSessionMutation.isPending}>
            <Save className="h-4 w-4 mr-2" />
            Complete Session
          </Button>
        </div>
      </div>

      {/* Progress Tracking */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-gray-900">Triage Progress</h3>
              <p className="text-sm text-gray-600">
                {triageCount} of {totalVulnerabilities} vulnerabilities triaged
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-32 bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${totalVulnerabilities > 0 ? (triageCount / totalVulnerabilities) * 100 : 0}%` }}
                ></div>
              </div>
              <span className="text-sm font-medium text-gray-900">
                {totalVulnerabilities > 0 ? Math.round((triageCount / totalVulnerabilities) * 100) : 0}%
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Vulnerability List */}
      {sessionDataLoading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-20 bg-gray-200 rounded"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {allVulnerabilities.map((vuln) => {
            const isDecided = triageDecisions[vuln.id];
            const decision = triageDecisions[vuln.id];
            const assignment = assignmentData[vuln.id] || {};

            return (
              <Card key={vuln.id} className={`${isDecided ? 'bg-green-50 border-green-200' : ''}`}>
                <CardContent className="p-6">
                  <div className="space-y-4">
                    {/* Vulnerability Details */}
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <Badge className={SEVERITY_COLORS[vuln.severity]}>
                            {vuln.severity}
                          </Badge>
                          <h3 className="font-semibold text-lg">{vuln.cve_id}</h3>
                          {isDecided && (
                            <Badge variant="success" className="capitalize">
                              {decision.replace('_', ' ')}
                            </Badge>
                          )}
                        </div>
                        <p className="text-gray-700 mb-2">
                          <span className="font-medium">{vuln.package_name}</span>
                          {vuln.package_version && ` (${vuln.package_version})`}
                        </p>
                        <p className="text-gray-600 text-sm mb-2">{vuln.title}</p>
                        <p className="text-sm text-gray-500">
                          Affects {vuln.affected_workloads || 1} workload{(vuln.affected_workloads || 1) !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>

                    {/* Decision Buttons */}
                    {!isDecided && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            onClick={() => handleMakeDecision(vuln.id, 'accept_risk')}
                            variant="outline"
                            size="sm"
                            loading={makeDecisionMutation.isPending}
                          >
                            Accept Risk
                          </Button>
                          <Button
                            onClick={() => handleMakeDecision(vuln.id, 'false_positive')}
                            variant="outline"
                            size="sm"
                            loading={makeDecisionMutation.isPending}
                          >
                            False Positive
                          </Button>
                          <Button
                            onClick={() => handleMakeDecision(vuln.id, 'escalate')}
                            variant="outline"
                            size="sm"
                            loading={makeDecisionMutation.isPending}
                          >
                            Escalate
                          </Button>
                          <Button
                            onClick={() => handleMakeDecision(vuln.id, 'remediate')}
                            variant="primary"
                            size="sm"
                            loading={makeDecisionMutation.isPending}
                          >
                            Remediate
                          </Button>
                        </div>

                        {/* Assignment Fields (show for all decisions) */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-gray-200">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Assign to (optional)
                            </label>
                            <input
                              type="text"
                              value={assignment.assigned_to || ''}
                              onChange={(e) => updateAssignmentData(vuln.id, 'assigned_to', e.target.value)}
                              placeholder="team@company.com"
                              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Target date (optional)
                            </label>
                            <input
                              type="date"
                              value={assignment.target_date || ''}
                              onChange={(e) => updateAssignmentData(vuln.id, 'target_date', e.target.value)}
                              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Notes (optional)
                            </label>
                            <input
                              type="text"
                              value={assignment.notes || ''}
                              onChange={(e) => updateAssignmentData(vuln.id, 'notes', e.target.value)}
                              placeholder="Additional context..."
                              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Show Decision Summary */}
                    {isDecided && assignment && (assignment.assigned_to || assignment.target_date || assignment.notes) && (
                      <div className="bg-gray-50 p-3 rounded-md">
                        <h4 className="font-medium text-sm text-gray-900 mb-2">Decision Details:</h4>
                        <div className="text-sm text-gray-700 space-y-1">
                          {assignment.assigned_to && <p><span className="font-medium">Assigned to:</span> {assignment.assigned_to}</p>}
                          {assignment.target_date && <p><span className="font-medium">Target date:</span> {assignment.target_date}</p>}
                          {assignment.notes && <p><span className="font-medium">Notes:</span> {assignment.notes}</p>}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalVulnerabilities === 0 && (
            <Card>
              <CardContent className="p-6 text-center">
                <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No Vulnerabilities to Triage</h3>
                <p className="text-gray-600">All vulnerabilities in the selected timeframe have been reviewed.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}