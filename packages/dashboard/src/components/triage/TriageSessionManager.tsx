import { Plus, Calendar, Users, FileText } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { TriageSession } from '../../types';
import { formatDate } from '../../utils';
import { TRIAGE_SESSION_STATUS_COLORS } from '../../constants/colors';

interface TriageSessionManagerProps {
  sessions: TriageSession[] | undefined;
  currentSession: TriageSession | null;
  isLoading: boolean;
  onSelectSession: (session: TriageSession) => void;
  onCreateSession: () => void;
}

export function TriageSessionManager({
  sessions,
  currentSession,
  isLoading,
  onSelectSession,
  onCreateSession
}: TriageSessionManagerProps) {
  const getStatusColor = (status: string) => {
    return TRIAGE_SESSION_STATUS_COLORS[status as keyof typeof TRIAGE_SESSION_STATUS_COLORS] ||
           TRIAGE_SESSION_STATUS_COLORS.PREPARING;
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="text-gray-500">Loading sessions...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Triage Sessions
          </CardTitle>
          <Button onClick={onCreateSession} size="sm">
            <Plus className="w-4 h-4 mr-2" />
            New Session
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {!sessions || sessions.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>No triage sessions found.</p>
            <p className="text-sm mt-2">Create your first session to get started.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => {
              const isActive = currentSession?.id === session.id;
              const statusConfig = getStatusColor(session.status);

              return (
                <div
                  key={session.id}
                  className={`border rounded-lg p-4 cursor-pointer transition-all ${
                    isActive
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'
                  }`}
                  onClick={() => onSelectSession(session)}
                >
                  <div className="flex items-start justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-medium text-gray-900">
                          {formatDate(session.session_date, 'PPP')}
                        </h3>
                        <Badge
                          variant="outline"
                          className={`text-xs ${statusConfig.tailwind}`}
                        >
                          {statusConfig.label}
                        </Badge>
                      </div>

                      {session.prep_lead && (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Users className="w-3 h-3" />
                          <span>Lead: {session.prep_lead}</span>
                        </div>
                      )}

                      {session.attendees && session.attendees.length > 0 && (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Users className="w-3 h-3" />
                          <span>{session.attendees.length} attendee(s)</span>
                        </div>
                      )}

                      <div className="flex items-center gap-4 text-sm text-gray-600">
                        <span>{session.vulnerabilities_reviewed} reviewed</span>
                        <span>{session.vulnerabilities_flagged} flagged</span>
                        {session.decisions_count !== undefined && (
                          <span>{session.decisions_count} decisions</span>
                        )}
                      </div>

                      {session.notes && (
                        <div className="flex items-start gap-2 text-sm text-gray-600">
                          <FileText className="w-3 h-3 mt-0.5" />
                          <span className="line-clamp-2">{session.notes}</span>
                        </div>
                      )}
                    </div>

                    {isActive && (
                      <div className="ml-4">
                        <Badge variant="default" className="bg-blue-600">
                          Active
                        </Badge>
                      </div>
                    )}
                  </div>

                  {session.session_duration_minutes && (
                    <div className="mt-3 pt-3 border-t text-sm text-gray-500">
                      Duration: {session.session_duration_minutes} minutes
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}