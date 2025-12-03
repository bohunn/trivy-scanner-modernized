import { useState } from 'react';
import { ChevronDown, ChevronUp, Package, ExternalLink, Server } from 'lucide-react';
import { AffectedWorkload } from '@trivy-scanner/types';
import { Badge } from '../ui/Badge';

interface AffectedWorkloadsProps {
  workloads: AffectedWorkload[];
  packageName: string;
  packageVersion?: string;
  fixedVersion?: string;
  applyToAll: boolean;
  onApplyToAllChange: (value: boolean) => void;
}

export function AffectedWorkloads({
  workloads,
  packageName,
  packageVersion,
  fixedVersion,
  applyToAll,
  onApplyToAllChange
}: AffectedWorkloadsProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  if (!workloads || workloads.length === 0) {
    return (
      <div className="text-sm text-gray-500 italic py-2">
        No open workload instances found for this vulnerability.
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-2 bg-gray-50 cursor-pointer hover:bg-gray-100"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <Server className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">
            Affected Workloads ({workloads.length})
          </span>
        </div>
        <div className="flex items-center gap-3">
          <label
            className="flex items-center gap-2 text-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => onApplyToAllChange(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-gray-600">Apply to all</span>
          </label>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          )}
        </div>
      </div>

      {/* Workload List */}
      {isExpanded && (
        <div className="divide-y divide-gray-100">
          {workloads.map((workload) => (
            <div
              key={workload.instance_id}
              className="px-3 py-2 hover:bg-gray-50 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <Package className="w-4 h-4 text-blue-500" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">
                      {workload.name}
                    </span>
                    <Badge variant="default" className="text-xs">
                      {workload.namespace}
                    </Badge>
                    <span className="text-xs text-gray-400">
                      {workload.kind}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
                    <span>
                      {packageName}
                      {packageVersion && `@${packageVersion}`}
                    </span>
                    {fixedVersion && (
                      <>
                        <span className="text-gray-300">→</span>
                        <span className="text-green-600 font-medium">
                          {fixedVersion} available
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <a
                href={`/vulnerabilities?workload=${workload.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-gray-100 text-gray-700 hover:bg-gray-200 rounded"
                onClick={(e) => e.stopPropagation()}
              >
                <ExternalLink className="w-3 h-3" />
                Details
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
