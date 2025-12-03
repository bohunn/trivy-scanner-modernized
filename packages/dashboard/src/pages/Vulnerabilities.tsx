import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { VulnerabilityTable } from '../components/VulnerabilityTable';
import { VulnerabilityFilters } from '../components/VulnerabilityFilters';
import { Pagination } from '../components/Pagination';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { VulnerabilityFilters as Filters } from '../types';
import { vulnerabilityService } from '../services/api';

export function Vulnerabilities() {
  const [filters, setFilters] = useState<Filters>({
    status: ['open', 'triaged'],
    page: 1,
    limit: 25,
    sort_by: 'first_detected',
    sort_order: 'desc'
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['vulnerabilities', filters],
    queryFn: () => vulnerabilityService.getVulnerabilities(filters as any),
    placeholderData: (previousData) => previousData
  });

  const handleFiltersChange = (newFilters: Filters) => {
    setFilters(newFilters);
  };

  const handlePageChange = (page: number) => {
    setFilters(prev => ({ ...prev, page }));
  };

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600">Failed to load vulnerabilities. Please try again.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      {data && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Vulnerabilities</p>
                <p className="text-2xl font-bold text-gray-900">{data?.pagination.total || 0}</p>
              </div>
              <div className="text-right text-sm text-gray-600">
                Showing {data?.data?.length || 0} of {data?.pagination.total || 0}
                {data?.pagination.total_pages > 1 && ` • Page ${data?.pagination.page} of ${data?.pagination.total_pages}`}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filter Vulnerabilities</CardTitle>
        </CardHeader>
        <CardContent>
          <VulnerabilityFilters
            filters={filters}
            onFiltersChange={handleFiltersChange}
            loading={isLoading}
          />
        </CardContent>
      </Card>

      {/* Results */}
      <Card>
        <CardHeader>
          <CardTitle>
            Vulnerabilities
            {data && (
              <span className="ml-2 text-sm font-normal text-gray-500">
                ({data?.pagination?.total || 0} total)
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <VulnerabilityTable
            vulnerabilities={data?.data as any || []}
            loading={isLoading}
          />
        </CardContent>
      </Card>

      {/* Pagination */}
      {data && (data?.pagination?.total_pages || 0) > 1 && (
        <Pagination
          currentPage={data?.pagination?.page || 1}
          totalPages={data?.pagination?.total_pages || 1}
          onPageChange={handlePageChange}
          disabled={isLoading}
        />
      )}
    </div>
  );
}