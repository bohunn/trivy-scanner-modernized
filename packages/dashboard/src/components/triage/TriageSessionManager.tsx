import { Plus, Calendar } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { TriageSession } from '../../types';
import { formatDateOnly } from '../../utils';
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
                  className={`border rounded-lg p-3 cursor-pointer transition-all ${
                    isActive
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'
                  }`}
                  onClick={() => onSelectSession(session)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <h3 className="font-medium text-gray-900">
                        {formatDateOnly(session.session_date)}
                      </h3>
                      <Badge
                        variant="info"
                        className={`text-xs ${statusConfig.tailwind}`}
                      >
                        {statusConfig.label}
                      </Badge>
                    </div>

                    {isActive && (
                      <Badge variant="default" className="bg-blue-600">
                        Active
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}