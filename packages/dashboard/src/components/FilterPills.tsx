import { X } from 'lucide-react';
import { VulnerabilityFilters } from '../types';

interface FilterPill {
  key: keyof VulnerabilityFilters;
  label: string;
  value: string;
}

interface FilterPillsProps {
  filters: FilterPill[];
  onRemove: (key: keyof VulnerabilityFilters) => void;
  onClearAll: () => void;
}

export function FilterPills({ filters, onRemove, onClearAll }: FilterPillsProps) {
  if (filters.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 py-3 px-4 bg-blue-50 border border-blue-100 rounded-lg">
      <span className="text-sm font-medium text-blue-700">Active filters:</span>

      {filters.map((filter) => (
        <span
          key={filter.key}
          className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-blue-200 rounded-full text-sm text-blue-800 shadow-sm"
        >
          <span className="font-medium">{filter.label}:</span>
          <span className="text-blue-600 max-w-[150px] truncate" title={filter.value}>
            {filter.value}
          </span>
          <button
            onClick={() => onRemove(filter.key)}
            className="ml-1 p-0.5 rounded-full hover:bg-blue-100 transition-colors"
            aria-label={`Remove ${filter.label} filter`}
          >
            <X className="h-3 w-3 text-blue-500" />
          </button>
        </span>
      ))}

      <button
        onClick={onClearAll}
        className="ml-2 text-sm text-blue-600 hover:text-blue-800 font-medium underline-offset-2 hover:underline transition-colors"
      >
        Clear all
      </button>
    </div>
  );
}
