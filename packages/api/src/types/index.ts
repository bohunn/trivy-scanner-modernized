// Re-export all shared types from the types package
export * from '@trivy-scanner/types';

// API-specific internal types that are not shared
// These types are only used internally within the API and not exposed

// Internal database query result types
export interface QueryFilters {
  severity?: string[];
  status?: string[];
  namespace?: string;
  workload?: string;
  scanner_type?: string;
  search?: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

// Internal service result types
export interface ServiceResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Internal aggregation types
export interface AggregationResult {
  count: number;
  field: string;
  value: string | number;
}