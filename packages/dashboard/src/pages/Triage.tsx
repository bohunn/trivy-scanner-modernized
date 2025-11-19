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
  ExternalLink,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Trash2,
  Download,
  ChevronDown,
  ChevronUp,
  Clock,
  AlertCircle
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
  const [selectedSeverities, setSelectedSeverities] = useState<string[]>(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
  const [selectedVulns, setSelectedVulns] = useState<Set<number>>(new Set());
  const [showCommentModal, setShowCommentModal] = useState<{ vulnId: number; vulnCve: string } | null>(null);
  const [commentText, setCommentText] = useState('');
  const [currentTriageIndex, setCurrentTriageIndex] = useState(0);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    remediate: true,
    escalate: true,
    accept_risk: false,
    false_positive: false
  });

  // Remediation form state
  const [showRemediateForm, setShowRemediateForm] = useState(false);
  const [remediateFormData, setRemediateFormData] = useState({
    assigned_to: '',
    target_date: '',
    notes: ''
  });

  const queryClient = useQueryClient();

  // Helper function to calculate suggested remediation date based on severity
  const calculateSuggestedDate = (severity: string): string => {
    const today = new Date();
    let daysToAdd = 30; // default

    switch (severity) {
      case 'CRITICAL':
        daysToAdd = 7;
        break;
      case 'HIGH':
        daysToAdd = 14;
        break;
      case 'MEDIUM':
        daysToAdd = 30;
        break;
      case 'LOW':
        daysToAdd = 60;
        break;
    }

    const suggestedDate = new Date(today);
    suggestedDate.setDate(today.getDate() + daysToAdd);
    return suggestedDate.toISOString().split('T')[0];
  };

  // Get all triage sessions
  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['enhanced-triage-sessions'],
    queryFn: () => apiService.getTriageSessions()
  });

  // Get vulnerabilities for preparation
  const { data: triageReport, isLoading: reportLoading } = useQuery({
    queryKey: ['triage-report', selectedDays, selectedNamespace],
    queryFn: () => apiService.getTriageReport(selectedDays, selectedNamespace || undefined),
    enabled: !currentSession || currentSession.status === 'PREPARING'
  });

  // Get preparations for current session
  const { data: preparations, isLoading: preparationsLoading } = useQuery({
    queryKey: ['triage-preparations', currentSession?.id],
    queryFn: () => apiService.getTriagePreparations(currentSession!.id),
    enabled: !!currentSession && (currentSession.status === 'PREPARING' || currentSession.status === 'ACTIVE')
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

  // Create triage decision mutation
  const createTriageDecisionMutation = useMutation({
    mutationFn: (decisionData: {
      session_id: number;
      vulnerability_id: number;
      decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive';
      assigned_to?: string;
      target_date?: string;
      notes?: string;
    }) => apiService.createTriageDecision(decisionData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triage-session-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['triage-preparations'] });
    }
  });

  // Complete triage session mutation
  const completeSessionMutation = useMutation({
    mutationFn: (sessionId: number) => apiService.completeTriageSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enhanced-triage-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['triage-session-metrics'] });
      setCurrentSession(null);
    }
  });

  // Delete triage session mutation
  const deleteSessionMutation = useMutation({
    mutationFn: (sessionId: number) => apiService.deleteTriageSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enhanced-triage-sessions'] });
      setCurrentSession(null);
    }
  });

  // Delete preparation mutation
  const deletePreparationMutation = useMutation({
    mutationFn: (prepId: number) => apiService.deleteTriagePreparation(prepId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triage-preparations'] });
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
      completeSessionMutation.mutate(currentSession.id);
    }
  };

  const addPreparationEntry = (vulnerability: Vulnerability, priority?: string, notes?: string) => {
    if (!currentSession) return;

    createPreparationMutation.mutate({
      session_id: currentSession.id,
      vulnerability_id: vulnerability.id,
      prep_status: notes ? 'pending' : 'pending',
      prep_notes: notes,
      preliminary_decision: undefined, // Removed - decisions happen in ACTIVE phase
      priority_flag: priority || 'medium', // Optional, defaults to medium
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

  const makeTriageDecision = (
    vulnerability_id: number,
    decision: 'accept_risk' | 'escalate' | 'remediate' | 'false_positive',
    notes?: string
  ) => {
    if (!currentSession) return;

    createTriageDecisionMutation.mutate({
      session_id: currentSession.id,
      vulnerability_id,
      decision,
      notes
    });

    // Move to next CVE after making a decision
    if (preparations && currentTriageIndex < preparations.length - 1) {
      setCurrentTriageIndex(currentTriageIndex + 1);
    }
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

            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2">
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
                    disabled={completeSessionMutation.isPending}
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
                <Button
                  variant="outline"
                  onClick={() => {
                    if (window.confirm('Are you sure you want to delete this triage session? This action cannot be undone.')) {
                      deleteSessionMutation.mutate(currentSession.id);
                    }
                  }}
                  disabled={deleteSessionMutation.isPending}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Session
                </Button>
              </div>
              {currentSession.status === 'PREPARING' && (
                <p className="text-sm text-gray-600 italic">
                  Review and prepare vulnerabilities, then click "Start Team Session" to begin the triage meeting.
                </p>
              )}
              {currentSession.status === 'ACTIVE' && (
                <p className="text-sm text-gray-600 italic">
                  Make triage decisions, then click "Complete Session" when finished.
                </p>
              )}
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
                  onClick={async () => {
                    const fullSession = await apiService.getTriageSessionById(session.id);
                    setCurrentSession(fullSession);
                  }}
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
                  <div className="flex items-center gap-3">
                    <div className="text-sm text-gray-500">
                      {formatRelativeTime(session.created_at)}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm('Are you sure you want to delete this triage session? This action cannot be undone.')) {
                          deleteSessionMutation.mutate(session.id);
                        }
                      }}
                      disabled={deleteSessionMutation.isPending}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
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
              <div className="mb-4 space-y-4">
                <div className="flex gap-4">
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

                {/* Severity Filtering */}
                <div className="border rounded-lg p-3 bg-gray-50">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-gray-700">
                      Severity Filter
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-sm">
                      <input
                        type="checkbox"
                        checked={triageReport && selectedVulns.size === triageReport.new_cves.filter((vuln: Vulnerability) => selectedSeverities.includes(vuln.severity)).length}
                        onChange={(e) => {
                          if (!triageReport) return;
                          const filteredVulns = triageReport.new_cves.filter((vuln: Vulnerability) => selectedSeverities.includes(vuln.severity));
                          if (e.target.checked) {
                            setSelectedVulns(new Set(filteredVulns.map((vuln: Vulnerability) => vuln.id)));
                          } else {
                            setSelectedVulns(new Set());
                          }
                        }}
                        className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                      />
                      Select All Visible
                    </label>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((severity) => (
                      <label key={severity} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedSeverities.includes(severity)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedSeverities([...selectedSeverities, severity]);
                            } else {
                              setSelectedSeverities(selectedSeverities.filter(s => s !== severity));
                            }
                          }}
                          className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                        />
                        <Badge className={SEVERITY_COLORS[severity as keyof typeof SEVERITY_COLORS]}>
                          {severity}
                        </Badge>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Bulk Actions */}
                {selectedVulns.size > 0 && (
                  <div className="border rounded-lg p-3 bg-blue-50 border-blue-200">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-blue-700">
                        {selectedVulns.size} vulnerability{selectedVulns.size > 1 ? 's' : ''} selected
                      </span>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            const filteredVulns = triageReport?.new_cves
                              .filter((vuln: Vulnerability) => selectedSeverities.includes(vuln.severity)) || [];
                            filteredVulns.forEach((vuln: Vulnerability) => {
                              if (selectedVulns.has(vuln.id)) {
                                addPreparationEntry(vuln);
                              }
                            });
                            setSelectedVulns(new Set());
                          }}
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          Add to Session
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const filteredVulns = triageReport?.new_cves
                              .filter((vuln: Vulnerability) => selectedSeverities.includes(vuln.severity)) || [];
                            filteredVulns.forEach((vuln: Vulnerability) => {
                              if (selectedVulns.has(vuln.id)) {
                                addPreparationEntry(vuln, 'high', 'Bulk flagged as high priority');
                              }
                            });
                            setSelectedVulns(new Set());
                          }}
                        >
                          <Flag className="w-4 h-4 mr-1" />
                          Flag High Priority
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedVulns(new Set())}
                        >
                          Clear Selection
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {reportLoading ? (
                <p>Loading vulnerabilities...</p>
              ) : triageReport ? (
                <div className="space-y-4">
                  {(() => {
                    // Group vulnerabilities by CVE ID
                    const groupedByCVE = triageReport.new_cves
                      .filter((vuln: Vulnerability) => selectedSeverities.includes(vuln.severity))
                      .reduce((acc: Record<string, Vulnerability[]>, vuln: Vulnerability) => {
                        const cveId = vuln.cve_id;
                        if (!acc[cveId]) {
                          acc[cveId] = [];
                        }
                        acc[cveId].push(vuln);
                        return acc;
                      }, {});

                    return Object.entries(groupedByCVE).map(([cveId, vulns]) => {
                      // Use the first vulnerability as the representative
                      const representative = vulns[0];
                      const allWorkloads = vulns.flatMap(v => v.workloads || []);
                      const uniqueVersions = [...new Set(vulns.map(v => v.package_version).filter(Boolean))];

                      return (
                    <div key={cveId} className="border rounded-lg p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-wrap">
                          <input
                            type="checkbox"
                            checked={vulns.some(v => selectedVulns.has(v.id))}
                            onChange={(e) => {
                              const newSelected = new Set(selectedVulns);
                              vulns.forEach(v => {
                                if (e.target.checked) {
                                  newSelected.add(v.id);
                                } else {
                                  newSelected.delete(v.id);
                                }
                              });
                              setSelectedVulns(newSelected);
                            }}
                            className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                          />
                          <Badge className={SEVERITY_COLORS[representative.severity]}>
                            {representative.severity}
                          </Badge>
                          <span className="font-medium">{cveId}</span>
                          <span className="text-gray-600">{representative.package_name}</span>
                          {vulns.length > 1 && (
                            <Badge variant="default" className="bg-purple-100 text-purple-800 border-purple-300">
                              {vulns.length} contexts
                            </Badge>
                          )}
                          {uniqueVersions.length > 0 && (
                            <span className="text-sm text-gray-500">
                              v{uniqueVersions.join(', v')}
                            </span>
                          )}
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.open(`/vulnerabilities/${representative.id}`, '_blank')}
                          >
                            <ExternalLink className="w-4 h-4 mr-1" />
                            Details
                          </Button>
                          {representative.primary_url && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => window.open(representative.primary_url, '_blank')}
                            >
                              <ExternalLink className="w-4 h-4 mr-1" />
                              Advisory
                            </Button>
                          )}
                          {cveId && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => window.open(`https://cve.mitre.org/cgi-bin/cvename.cgi?name=${cveId}`, '_blank')}
                            >
                              <ExternalLink className="w-4 h-4 mr-1" />
                              CVE Database
                            </Button>
                          )}
                          {(() => {
                            // Check if any of the vulns in this group are already added
                            const isAdded = vulns.some(v =>
                              preparations?.some(prep => prep.vulnerability_id === v.id)
                            );

                            return (
                              <Button
                                size="sm"
                                onClick={() => {
                                  // Add all contexts of this CVE to the session
                                  vulns.forEach(v => addPreparationEntry(v));
                                }}
                                disabled={isAdded}
                                className={isAdded ? 'bg-green-100 text-green-700 border-green-300' : ''}
                              >
                                {isAdded ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 mr-1" />
                                    Added
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-4 h-4 mr-1" />
                                    Add to Session {vulns.length > 1 ? `(${vulns.length})` : ''}
                                  </>
                                )}
                              </Button>
                            );
                          })()}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              // Flag all contexts as high priority
                              vulns.forEach(v => addPreparationEntry(v, 'high', 'Flagged as high priority'));
                            }}
                          >
                            <Flag className="w-4 h-4 mr-1" />
                            Flag High Priority
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowCommentModal({ vulnId: representative.id, vulnCve: cveId })}
                          >
                            <MessageSquare className="w-4 h-4 mr-1" />
                            Add with Notes
                          </Button>
                        </div>
                      </div>

                      {/* CVE Details */}
                      <div className="space-y-2">
                        <p className="text-sm text-gray-600">{representative.title}</p>
                        {representative.description && (
                          <p className="text-xs text-gray-500 leading-relaxed">{representative.description}</p>
                        )}
                      </div>

                      {/* Multiple Contexts Info */}
                      {vulns.length > 1 && (
                        <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                          <p className="text-sm font-medium text-purple-800 mb-1">
                            This CVE appears in {vulns.length} different contexts:
                          </p>
                          <div className="flex flex-wrap gap-2 text-xs">
                            {uniqueVersions.map((version, idx) => (
                              <span key={idx} className="bg-white px-2 py-1 rounded border border-purple-200">
                                v{version}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Affected Images/Workloads - Show all workloads from all contexts */}
                      {allWorkloads && allWorkloads.length > 0 && (
                        <div className="border-t pt-3 mt-3">
                          <p className="text-sm font-medium text-gray-700 mb-2">
                            Affected Images & Namespaces ({allWorkloads.length} total):
                          </p>
                          <div className="space-y-2">
                            {allWorkloads.slice(0, 5).map((workload, idx) => (
                              <div key={`${workload.id}-${idx}`} className="bg-gray-50 rounded-lg p-2 space-y-1">
                                <div className="flex items-center gap-2 text-xs">
                                  <Badge variant="default" className="text-xs bg-blue-100 text-blue-800">
                                    {workload.namespace}
                                  </Badge>
                                  <span className="text-gray-600 font-medium">{workload.name}</span>
                                  <span className="text-gray-500">({workload.kind})</span>
                                </div>
                                {workload.image_name && (
                                  <div className="text-xs text-gray-600">
                                    <span className="font-medium">Image:</span>{' '}
                                    <span className="font-mono bg-gray-200 px-1 rounded">
                                      {workload.image_name}
                                      {workload.image_tag && (
                                        <span className="text-blue-600">:{workload.image_tag}</span>
                                      )}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ))}
                            {allWorkloads.length > 5 && (
                              <p className="text-xs text-gray-500">
                                +{allWorkloads.length - 5} more workloads
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Metadata */}
                      <div className="flex items-center justify-between text-xs text-gray-500 border-t pt-2">
                        <span>
                          Affects {allWorkloads.length} workload(s) in {vulns.length} context(s) • First detected {formatRelativeTime(representative.first_detected)}
                        </span>
                        {representative.fixed_version && (
                          <span className="text-green-600">Fixed in: {representative.fixed_version}</span>
                        )}
                      </div>
                    </div>
                      );
                    });
                  })()}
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
            <CardContent className="space-y-4">
              {/* Start Triage Button at Top */}
              {currentSession?.status === 'PREPARING' && (
                <Button
                  onClick={() => updateSessionStatusMutation.mutate({
                    sessionId: currentSession.id,
                    status: 'ACTIVE',
                    user: currentSession.prep_lead || 'system'
                  })}
                  disabled={updateSessionStatusMutation.isPending || !preparations || preparations.length === 0}
                  className="w-full"
                >
                  <Play className="w-4 h-4 mr-2" />
                  Start Triage Session
                </Button>
              )}

              {/* CVE List */}
              {preparationsLoading ? (
                <p className="text-sm text-gray-500">Loading preparations...</p>
              ) : preparations && preparations.length > 0 ? (
                <>
                  <div className="max-h-96 overflow-y-auto border rounded-lg">
                    <div className="divide-y">
                      {preparations.map((prep: TriagePreparation) => (
                        <div key={prep.id} className="p-3 hover:bg-gray-50 flex items-center justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <Badge className={SEVERITY_COLORS[prep.severity as keyof typeof SEVERITY_COLORS] || SEVERITY_COLORS.UNKNOWN}>
                                {prep.severity}
                              </Badge>
                              <Badge className={PRIORITY_COLORS[prep.priority_flag as keyof typeof PRIORITY_COLORS]}>
                                {prep.priority_flag?.toUpperCase()}
                              </Badge>
                              <span className="font-medium text-sm truncate">{prep.cve_id}</span>
                            </div>
                            <p className="text-xs text-gray-600 truncate">{prep.package_name}</p>
                            {prep.prep_notes && (
                              <p className="text-xs text-gray-500 mt-1 truncate" title={prep.prep_notes}>
                                {prep.prep_notes}
                              </p>
                            )}
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              if (prep.id && window.confirm(`Remove ${prep.cve_id} from this session?`)) {
                                deletePreparationMutation.mutate(prep.id);
                              }
                            }}
                            disabled={deletePreparationMutation.isPending}
                            className="flex-shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Total Count */}
                  <div className="flex items-center justify-between pt-2 border-t">
                    <span className="text-sm font-medium text-gray-700">Total CVEs</span>
                    <span className="text-lg font-bold">{preparations.length}</span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-gray-500 text-center py-8">
                  No CVEs added yet. Start by adding vulnerabilities from the list.
                </p>
              )}
            </CardContent>
          </Card>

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

  // Render active triage session with CVE navigation
  const renderActiveTriageSession = () => {
    if (!preparations || preparations.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg">No prepared vulnerabilities for this session.</p>
          <p className="text-gray-400 text-sm mt-2">Please complete the preparation phase first.</p>
        </div>
      );
    }

    // Get all prepared vulnerabilities sorted by priority
    const prioritizedVulns = preparations
      .sort((a, b) => {
        const priorityOrder = { 'critical': 0, 'high': 1, 'medium': 2, 'low': 3 };
        return priorityOrder[a.priority_flag as keyof typeof priorityOrder] - priorityOrder[b.priority_flag as keyof typeof priorityOrder];
      });

    const currentVuln = prioritizedVulns[currentTriageIndex];
    if (!currentVuln) return null;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex items-center gap-4 flex-1">
            <Button variant="outline" onClick={() => setCurrentSession(null)}>
              ← Back
            </Button>
            <h2 className="text-2xl font-bold">Active Triage Session</h2>
            <Badge className={STATUS_COLORS[currentSession!.status]}>
              {currentSession!.status}
            </Badge>
          </div>
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <span className="text-sm text-gray-600">
              {currentTriageIndex + 1} of {prioritizedVulns.length} prioritized CVEs
            </span>
            <Button
              onClick={completeSession}
              disabled={completeSessionMutation.isPending}
              className="ml-auto sm:ml-0"
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              Complete Session
            </Button>
          </div>
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center justify-between bg-gray-50 p-4 rounded-lg">
          <Button
            variant="outline"
            onClick={() => setCurrentTriageIndex(Math.max(0, currentTriageIndex - 1))}
            disabled={currentTriageIndex === 0}
          >
            <ChevronLeft className="w-4 h-4 mr-2" />
            Previous
          </Button>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentTriageIndex(0)}
              disabled={currentTriageIndex === 0}
            >
              First
            </Button>
            <span className="px-3 py-2 text-sm bg-white rounded border">
              {currentTriageIndex + 1} / {prioritizedVulns.length}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentTriageIndex(prioritizedVulns.length - 1)}
              disabled={currentTriageIndex === prioritizedVulns.length - 1}
            >
              Last
            </Button>
          </div>

          <Button
            variant="outline"
            onClick={() => setCurrentTriageIndex(Math.min(prioritizedVulns.length - 1, currentTriageIndex + 1))}
            disabled={currentTriageIndex === prioritizedVulns.length - 1}
          >
            Next
            <ChevronRight className="w-4 h-4 ml-2" />
          </Button>
        </div>

        {/* Current CVE Display */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Current CVE: {currentVuln.cve_id || 'N/A'}</CardTitle>
                  <Badge className={PRIORITY_COLORS[currentVuln.priority_flag as keyof typeof PRIORITY_COLORS]}>
                    {currentVuln.priority_flag?.toUpperCase()} PRIORITY
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* CVE Details */}
                {currentVuln.cve_id && (
                  <>
                    <div className="flex items-center gap-3">
                      <Badge className={SEVERITY_COLORS[currentVuln.severity as keyof typeof SEVERITY_COLORS] || SEVERITY_COLORS.UNKNOWN}>
                        {currentVuln.severity || 'UNKNOWN'}
                      </Badge>
                      <span className="text-gray-600">{currentVuln.package_name}</span>
                    </div>

                    <div>
                      <h4 className="font-medium mb-2">Description</h4>
                      <p className="text-sm text-gray-600">{currentVuln.title}</p>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => window.open(`/vulnerabilities/${currentVuln.vulnerability_id}`, '_blank')}
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        View Details
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => window.open(`https://cve.mitre.org/cgi-bin/cvename.cgi?name=${currentVuln.cve_id}`, '_blank')}
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        CVE Database
                      </Button>
                    </div>

                    {/* Workload Information */}
                    {currentVuln.workloads && currentVuln.workloads.length > 0 && (
                      <div>
                        <h4 className="font-medium mb-2">Found in Workloads</h4>
                        <div className="space-y-2">
                          {currentVuln.workloads.map((workload: any, index: number) => (
                            <div key={index} className="bg-gray-50 rounded-lg p-2 space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <Badge variant="default" className="text-xs bg-blue-100 text-blue-800">
                                  {workload.namespace}
                                </Badge>
                                <span className="text-gray-600 font-medium">{workload.name}</span>
                                <span className="text-gray-500">({workload.kind})</span>
                              </div>
                              {workload.image_name && (
                                <div className="text-xs text-gray-600">
                                  <span className="font-medium">Image:</span>{' '}
                                  <span className="font-mono bg-gray-200 px-1 rounded">
                                    {workload.image_name}
                                    {workload.image_tag && (
                                      <span className="text-blue-600">:{workload.image_tag}</span>
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Preparation Notes */}
                {currentVuln.prep_notes && (
                  <div>
                    <h4 className="font-medium mb-2">Preparation Notes</h4>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <p className="text-sm text-blue-800">{currentVuln.prep_notes}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Decision Panel */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Make Decision</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button
                  className="w-full justify-start"
                  variant="outline"
                  onClick={() => makeTriageDecision(currentVuln.vulnerability_id, 'accept_risk', 'Risk accepted during triage session')}
                  disabled={createTriageDecisionMutation.isPending}
                >
                  <CheckCircle2 className="w-4 h-4 mr-2 text-green-600" />
                  Accept Risk
                </Button>
                <Button
                  className="w-full justify-start"
                  variant="outline"
                  onClick={() => makeTriageDecision(currentVuln.vulnerability_id, 'escalate', 'Escalated for security review')}
                  disabled={createTriageDecisionMutation.isPending}
                >
                  <Flag className="w-4 h-4 mr-2 text-orange-600" />
                  Escalate
                </Button>
                <Button
                  className="w-full justify-start"
                  variant="outline"
                  onClick={() => setShowRemediateForm(true)}
                  disabled={createTriageDecisionMutation.isPending}
                >
                  <Target className="w-4 h-4 mr-2 text-blue-600" />
                  Remediate
                </Button>
                <Button
                  className="w-full justify-start"
                  variant="outline"
                  onClick={() => makeTriageDecision(currentVuln.vulnerability_id, 'false_positive', 'Marked as false positive')}
                  disabled={createTriageDecisionMutation.isPending}
                >
                  <X className="w-4 h-4 mr-2 text-red-600" />
                  False Positive
                </Button>
                <Button
                  className="w-full justify-start"
                  variant="outline"
                  onClick={() => {
                    if (preparations && currentTriageIndex < preparations.length - 1) {
                      setCurrentTriageIndex(currentTriageIndex + 1);
                    }
                  }}
                >
                  <SkipForward className="w-4 h-4 mr-2 text-gray-600" />
                  Skip for Now
                </Button>
              </CardContent>
            </Card>

            {showRemediateForm && currentVuln && (
              <Card className="mt-4 border-blue-200 bg-blue-50">
                <CardContent className="pt-6">
                  <h3 className="font-semibold mb-4">Remediation Details</h3>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Assign To <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="developer@company.com or team name"
                        value={remediateFormData.assigned_to}
                        onChange={(e) => setRemediateFormData({
                          ...remediateFormData,
                          assigned_to: e.target.value
                        })}
                        className="w-full px-3 py-2 border rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Target Fix Date <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={remediateFormData.target_date}
                        onChange={(e) => setRemediateFormData({
                          ...remediateFormData,
                          target_date: e.target.value
                        })}
                        min={new Date().toISOString().split('T')[0]}
                        className="w-full px-3 py-2 border rounded-md"
                      />
                      <p className="text-sm text-gray-600 mt-1">
                        Suggested: {calculateSuggestedDate(currentVuln.severity || 'MEDIUM')}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">
                        Notes (optional)
                      </label>
                      <textarea
                        placeholder="Additional context or requirements... (Ctrl+Enter to submit)"
                        value={remediateFormData.notes}
                        onChange={(e) => setRemediateFormData({
                          ...remediateFormData,
                          notes: e.target.value
                        })}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            if (remediateFormData.assigned_to && remediateFormData.target_date) {
                              createTriageDecisionMutation.mutate({
                                session_id: currentSession!.id,
                                vulnerability_id: currentVuln.vulnerability_id,
                                decision: 'remediate',
                                assigned_to: remediateFormData.assigned_to,
                                target_date: remediateFormData.target_date,
                                notes: remediateFormData.notes || 'Requires remediation'
                              });
                              setShowRemediateForm(false);
                              setRemediateFormData({ assigned_to: '', target_date: '', notes: '' });

                              // Move to next CVE after making a decision
                              if (preparations && currentTriageIndex < preparations.length - 1) {
                                setCurrentTriageIndex(currentTriageIndex + 1);
                              }
                            }
                          }
                        }}
                        rows={3}
                        className="w-full px-3 py-2 border rounded-md"
                      />
                    </div>

                    <div className="flex gap-2">
                      <Button
                        onClick={() => {
                          createTriageDecisionMutation.mutate({
                            session_id: currentSession!.id,
                            vulnerability_id: currentVuln.vulnerability_id,
                            decision: 'remediate',
                            assigned_to: remediateFormData.assigned_to,
                            target_date: remediateFormData.target_date,
                            notes: remediateFormData.notes || 'Requires remediation'
                          });
                          setShowRemediateForm(false);
                          setRemediateFormData({ assigned_to: '', target_date: '', notes: '' });

                          // Move to next CVE after making a decision
                          if (preparations && currentTriageIndex < preparations.length - 1) {
                            setCurrentTriageIndex(currentTriageIndex + 1);
                          }
                        }}
                        disabled={!remediateFormData.assigned_to || !remediateFormData.target_date || createTriageDecisionMutation.isPending}
                      >
                        Confirm Remediation
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setShowRemediateForm(false);
                          setRemediateFormData({ assigned_to: '', target_date: '', notes: '' });
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Session Progress */}
            <Card>
              <CardHeader>
                <CardTitle>Session Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Prioritized CVEs</span>
                    <span>{prioritizedVulns.length}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Reviewed</span>
                    <span>{currentTriageIndex + 1}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Remaining</span>
                    <span>{prioritizedVulns.length - currentTriageIndex - 1}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
                    <div
                      className="bg-blue-600 h-2 rounded-full"
                      style={{ width: `${((currentTriageIndex + 1) / prioritizedVulns.length) * 100}%` }}
                    ></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  };

  // Render completed session with detailed audit trail
  const renderCompletedSession = () => {
    if (!currentSession) return null;

    const decisions = currentSession.decisions || [];

    // Group decisions by type
    const decisionsByType = {
      remediate: decisions.filter(d => d.decision === 'remediate'),
      escalate: decisions.filter(d => d.decision === 'escalate'),
      accept_risk: decisions.filter(d => d.decision === 'accept_risk'),
      false_positive: decisions.filter(d => d.decision === 'false_positive')
    };

    const toggleSection = (section: string) => {
      setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const exportToJSON = () => {
      const exportData = {
        session: {
          id: currentSession.id,
          session_date: currentSession.session_date,
          status: currentSession.status,
          prep_lead: currentSession.prep_lead,
          created_at: currentSession.created_at,
          completed_at: currentSession.completed_at
        },
        metrics: sessionMetrics,
        decisions: decisions.map(d => ({
          cve_id: d.cve_id,
          severity: d.severity,
          package_name: d.package_name,
          package_version: d.package_version,
          decision: d.decision,
          assigned_to: d.assigned_to,
          target_date: d.target_date,
          notes: d.notes,
          affected_workloads: d.affected_workloads,
          remediation_status: d.remediation_status,
          remediation_completed_at: d.remediation_completed_at
        }))
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `triage-session-${currentSession.id}-${currentSession.session_date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const exportToCSV = () => {
      const csvRows = [
        ['CVE ID', 'Severity', 'Package', 'Version', 'Decision', 'Assigned To', 'Target Date', 'Affected Workloads', 'Remediation Status', 'Notes'].join(',')
      ];

      decisions.forEach(d => {
        const row = [
          d.cve_id || '',
          d.severity || '',
          d.package_name || '',
          d.package_version || '',
          d.decision,
          d.assigned_to || '',
          d.target_date || '',
          d.affected_workloads || 0,
          d.remediation_status || 'N/A',
          `"${(d.notes || '').replace(/"/g, '""')}"`
        ].join(',');
        csvRows.push(row);
      });

      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `triage-session-${currentSession.id}-${currentSession.session_date}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const renderDecisionCard = (decision: any) => {
      const REMEDIATION_STATUS_COLORS = {
        planned: 'text-blue-600 bg-blue-50 border-blue-200',
        in_progress: 'text-orange-600 bg-orange-50 border-orange-200',
        completed: 'text-green-600 bg-green-50 border-green-200',
        abandoned: 'text-gray-600 bg-gray-50 border-gray-200'
      };

      return (
        <div key={decision.id} className="border rounded-lg p-4 space-y-3 hover:bg-gray-50">
          {/* CVE Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3 flex-wrap">
              <Badge className={SEVERITY_COLORS[decision.severity as keyof typeof SEVERITY_COLORS] || SEVERITY_COLORS.UNKNOWN}>
                {decision.severity}
              </Badge>
              <span className="font-medium text-lg">{decision.cve_id}</span>
              <span className="text-gray-600">{decision.package_name}</span>
              {decision.package_version && (
                <span className="text-sm text-gray-500">v{decision.package_version}</span>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => window.open(`/vulnerabilities/${decision.vulnerability_id}`, '_blank')}
              >
                <ExternalLink className="w-4 h-4 mr-1" />
                Details
              </Button>
              {decision.cve_id && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(`https://nvd.nist.gov/vuln/detail/${decision.cve_id}`, '_blank')}
                  >
                    <ExternalLink className="w-4 h-4 mr-1" />
                    NVD
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(`https://cve.mitre.org/cgi-bin/cvename.cgi?name=${decision.cve_id}`, '_blank')}
                  >
                    <ExternalLink className="w-4 h-4 mr-1" />
                    MITRE
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* CVE Description */}
          {decision.title && (
            <p className="text-sm text-gray-700">{decision.title}</p>
          )}

          {/* Decision Info */}
          <div className="flex items-center gap-4 text-sm text-gray-600">
            {decision.assigned_to && (
              <div className="flex items-center gap-1">
                <Target className="w-4 h-4" />
                <span>Assigned: {decision.assigned_to}</span>
              </div>
            )}
            {decision.target_date && (
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                <span>Target: {formatDate(decision.target_date)}</span>
              </div>
            )}
            {decision.affected_workloads > 0 && (
              <div className="flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                <span>{decision.affected_workloads} workload(s)</span>
              </div>
            )}
          </div>

          {/* Remediation Status (for remediate decisions) */}
          {decision.decision === 'remediate' && decision.remediation_status && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-blue-900">Remediation Status</span>
                <Badge className={REMEDIATION_STATUS_COLORS[decision.remediation_status as keyof typeof REMEDIATION_STATUS_COLORS]}>
                  {decision.remediation_status.toUpperCase().replace('_', ' ')}
                </Badge>
              </div>
              {decision.remediation_completed_at && (
                <div className="text-xs text-blue-800">
                  <CheckCircle2 className="w-3 h-3 inline mr-1" />
                  Completed: {formatDate(decision.remediation_completed_at)}
                  {decision.remediation_completion_method && ` (${decision.remediation_completion_method.replace('_', ' ')})`}
                </div>
              )}
            </div>
          )}

          {/* Decision Notes */}
          {decision.notes && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-sm text-gray-700">{decision.notes}</p>
            </div>
          )}

          {/* Affected Workloads */}
          {decision.workloads && decision.workloads.length > 0 && (
            <div className="border-t pt-3">
              <p className="text-sm font-medium text-gray-700 mb-2">
                Affected Workloads ({decision.workloads.length}):
              </p>
              <div className="space-y-2">
                {decision.workloads.slice(0, 3).map((workload: any, idx: number) => (
                  <div key={`${workload.id}-${idx}`} className="bg-gray-50 rounded-lg p-2 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant="default" className="text-xs bg-blue-100 text-blue-800">
                        {workload.namespace}
                      </Badge>
                      <span className="text-gray-600 font-medium">{workload.name}</span>
                      <span className="text-gray-500">({workload.kind})</span>
                    </div>
                    {workload.image_name && (
                      <div className="text-xs text-gray-600">
                        <span className="font-medium">Image:</span>{' '}
                        <span className="font-mono bg-gray-200 px-1 rounded">
                          {workload.image_name}
                          {workload.image_tag && (
                            <span className="text-blue-600">:{workload.image_tag}</span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
                {decision.workloads.length > 3 && (
                  <p className="text-xs text-gray-500">
                    +{decision.workloads.length - 3} more workloads
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Fixed Version */}
          {decision.fixed_version && (
            <div className="text-xs text-green-600 border-t pt-2">
              <span className="font-medium">Fixed in:</span> {decision.fixed_version}
            </div>
          )}
        </div>
      );
    };

    const renderDecisionSection = (title: string, decisionType: string, icon: any, count: number, color: string) => {
      const isExpanded = expandedSections[decisionType];
      const sectionDecisions = decisionsByType[decisionType as keyof typeof decisionsByType];

      return (
        <Card key={decisionType}>
          <CardHeader>
            <div
              className="flex items-center justify-between cursor-pointer"
              onClick={() => toggleSection(decisionType)}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${color}`}>
                  {icon}
                </div>
                <div>
                  <CardTitle className="text-lg">{title}</CardTitle>
                  <p className="text-sm text-gray-600">{count} decision{count !== 1 ? 's' : ''}</p>
                </div>
              </div>
              <Button variant="outline" size="sm">
                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </Button>
            </div>
          </CardHeader>
          {isExpanded && sectionDecisions.length > 0 && (
            <CardContent>
              <div className="space-y-4">
                {sectionDecisions.map(renderDecisionCard)}
              </div>
            </CardContent>
          )}
        </Card>
      );
    };

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button variant="outline" onClick={() => setCurrentSession(null)}>
              ← Back
            </Button>
            <div>
              <h2 className="text-2xl font-bold">Completed Session Audit Trail</h2>
              <p className="text-sm text-gray-600">
                {formatDate(currentSession.session_date)} • {currentSession.prep_lead}
              </p>
            </div>
            <Badge className={STATUS_COLORS[currentSession.status]}>
              {currentSession.status}
            </Badge>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={exportToJSON}>
              <Download className="w-4 h-4 mr-2" />
              Export JSON
            </Button>
            <Button variant="outline" size="sm" onClick={exportToCSV}>
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Decision Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Decision Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-blue-600">{decisionsByType.remediate.length}</p>
                <p className="text-sm text-gray-600">Remediate</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-orange-600">{decisionsByType.escalate.length}</p>
                <p className="text-sm text-gray-600">Escalate</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-green-600">{decisionsByType.accept_risk.length}</p>
                <p className="text-sm text-gray-600">Accept Risk</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-600">{decisionsByType.false_positive.length}</p>
                <p className="text-sm text-gray-600">False Positive</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Detailed Decisions by Type */}
        <div className="space-y-4">
          {renderDecisionSection(
            'Remediate',
            'remediate',
            <Target className="w-5 h-5 text-blue-600" />,
            decisionsByType.remediate.length,
            'bg-blue-50'
          )}
          {renderDecisionSection(
            'Escalate',
            'escalate',
            <Flag className="w-5 h-5 text-orange-600" />,
            decisionsByType.escalate.length,
            'bg-orange-50'
          )}
          {renderDecisionSection(
            'Accept Risk',
            'accept_risk',
            <CheckCircle2 className="w-5 h-5 text-green-600" />,
            decisionsByType.accept_risk.length,
            'bg-green-50'
          )}
          {renderDecisionSection(
            'False Positive',
            'false_positive',
            <X className="w-5 h-5 text-gray-600" />,
            decisionsByType.false_positive.length,
            'bg-gray-50'
          )}
        </div>

        {/* Session Metrics and Bulk Plans */}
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
    );
  };

  // Main render
  return (
    <div className="space-y-6">
      {!currentSession ? (
        renderSessionOverview()
      ) : currentSession.status === 'PREPARING' ? (
        renderPreparationPhase()
      ) : currentSession.status === 'ACTIVE' ? (
        renderActiveTriageSession()
      ) : (
        renderCompletedSession()
      )}

      {/* Comment Modal */}
      {showCommentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add Comment to {showCommentModal.vulnCve}</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowCommentModal(null);
                  setCommentText('');
                }}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Comment
                </label>
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add your comment about this vulnerability..."
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowCommentModal(null);
                    setCommentText('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (commentText.trim() && currentSession) {
                      addPreparationEntry(
                        { id: showCommentModal.vulnId } as Vulnerability,
                        undefined,
                        commentText.trim()
                      );
                      setShowCommentModal(null);
                      setCommentText('');
                    }
                  }}
                  disabled={!commentText.trim()}
                >
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Add with Notes
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}