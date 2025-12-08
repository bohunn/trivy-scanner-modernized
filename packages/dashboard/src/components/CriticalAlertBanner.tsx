import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock, ShieldAlert } from 'lucide-react';

interface CriticalAlertBannerProps {
  criticalCount: number;
  highCount: number;
  overdueCritical?: number;
  overdueHigh?: number;
}

export function CriticalAlertBanner({
  criticalCount,
  highCount,
  overdueCritical = 0,
  overdueHigh = 0
}: CriticalAlertBannerProps) {
  const totalUrgent = criticalCount + highCount;
  const totalOverdue = overdueCritical + overdueHigh;

  if (totalUrgent === 0) return null;

  const hasCritical = criticalCount > 0;
  const hasOverdue = totalOverdue > 0;

  return (
    <div
      className={`
        relative overflow-hidden rounded-xl border-2 p-4 mb-6
        ${hasCritical
          ? 'bg-gradient-to-r from-red-50 via-red-50 to-orange-50 border-red-200'
          : 'bg-gradient-to-r from-orange-50 to-yellow-50 border-orange-200'
        }
      `}
    >
      {/* Background pattern */}
      <div className="absolute inset-0 opacity-5">
        <div className="absolute inset-0" style={{
          backgroundImage: `repeating-linear-gradient(
            45deg,
            transparent,
            transparent 10px,
            currentColor 10px,
            currentColor 11px
          )`
        }} />
      </div>

      <div className="relative flex items-center justify-between gap-4 flex-wrap">
        {/* Left: Alert icon and main message */}
        <div className="flex items-center gap-4">
          <div className={`
            flex-shrink-0 p-3 rounded-full
            ${hasCritical ? 'bg-red-100' : 'bg-orange-100'}
          `}>
            <ShieldAlert className={`h-6 w-6 ${hasCritical ? 'text-red-600' : 'text-orange-600'}`} />
          </div>

          <div>
            <h3 className={`text-lg font-bold ${hasCritical ? 'text-red-900' : 'text-orange-900'}`}>
              {totalUrgent} Urgent {totalUrgent === 1 ? 'Vulnerability' : 'Vulnerabilities'} Require Attention
            </h3>
            <div className="flex items-center gap-4 mt-1 text-sm">
              {criticalCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
                  <span className="font-semibold text-red-700">{criticalCount} Critical</span>
                </span>
              )}
              {highCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-orange-500" />
                  <span className="font-semibold text-orange-700">{highCount} High</span>
                </span>
              )}
              {hasOverdue && (
                <span className="flex items-center gap-1.5 text-red-600">
                  <Clock className="h-3.5 w-3.5" />
                  <span className="font-semibold">{totalOverdue} Overdue SLA</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Action button */}
        <Link
          to="/vulnerabilities?severity=CRITICAL,HIGH&status=open,triaged"
          className={`
            inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm
            transition-all hover:scale-105 active:scale-100 shadow-sm
            ${hasCritical
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-orange-600 text-white hover:bg-orange-700'
            }
          `}
        >
          <AlertTriangle className="h-4 w-4" />
          Review Now
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
