// Centralized color constants for the dashboard
// Prevents duplication and ensures consistent theming

export const SEVERITY_COLORS = {
  CRITICAL: {
    hex: '#dc2626',
    tailwind: 'text-red-600 bg-red-50 border-red-200',
    textOnly: 'text-red-600',
    bgOnly: 'bg-red-50',
    borderOnly: 'border-red-200'
  },
  HIGH: {
    hex: '#f59e0b',
    tailwind: 'text-orange-600 bg-orange-50 border-orange-200',
    textOnly: 'text-orange-600',
    bgOnly: 'bg-orange-50',
    borderOnly: 'border-orange-200'
  },
  MEDIUM: {
    hex: '#eab308',
    tailwind: 'text-yellow-600 bg-yellow-50 border-yellow-200',
    textOnly: 'text-yellow-600',
    bgOnly: 'bg-yellow-50',
    borderOnly: 'border-yellow-200'
  },
  LOW: {
    hex: '#3b82f6',
    tailwind: 'text-blue-600 bg-blue-50 border-blue-200',
    textOnly: 'text-blue-600',
    bgOnly: 'bg-blue-50',
    borderOnly: 'border-blue-200'
  },
  UNKNOWN: {
    hex: '#6b7280',
    tailwind: 'text-gray-600 bg-gray-50 border-gray-200',
    textOnly: 'text-gray-600',
    bgOnly: 'bg-gray-50',
    borderOnly: 'border-gray-200'
  }
} as const;

export const STATUS_COLORS = {
  accepted_risk: {
    tailwind: 'text-yellow-700 bg-yellow-100 border-yellow-300',
    label: 'Accepted Risk',
    textOnly: 'text-yellow-700',
    bgOnly: 'bg-yellow-100'
  },
  false_positive: {
    tailwind: 'text-gray-700 bg-gray-100 border-gray-300',
    label: 'False Positive',
    textOnly: 'text-gray-700',
    bgOnly: 'bg-gray-100'
  },
  needs_remediation: {
    tailwind: 'text-red-700 bg-red-100 border-red-300',
    label: 'Needs Remediation',
    textOnly: 'text-red-700',
    bgOnly: 'bg-red-100'
  },
  duplicate: {
    tailwind: 'text-blue-700 bg-blue-100 border-blue-300',
    label: 'Duplicate',
    textOnly: 'text-blue-700',
    bgOnly: 'bg-blue-100'
  },
  open: {
    tailwind: 'text-red-700 bg-red-100 border-red-300',
    label: 'Open',
    textOnly: 'text-red-700',
    bgOnly: 'bg-red-100'
  },
  resolved: {
    tailwind: 'text-green-700 bg-green-100 border-green-300',
    label: 'Resolved',
    textOnly: 'text-green-700',
    bgOnly: 'bg-green-100'
  }
} as const;

export const PRIORITY_COLORS = {
  critical: {
    tailwind: 'text-red-700 bg-red-100 border-red-300',
    label: 'Critical',
    textOnly: 'text-red-700',
    bgOnly: 'bg-red-100'
  },
  high: {
    tailwind: 'text-orange-700 bg-orange-100 border-orange-300',
    label: 'High',
    textOnly: 'text-orange-700',
    bgOnly: 'bg-orange-100'
  },
  medium: {
    tailwind: 'text-yellow-700 bg-yellow-100 border-yellow-300',
    label: 'Medium',
    textOnly: 'text-yellow-700',
    bgOnly: 'bg-yellow-100'
  },
  low: {
    tailwind: 'text-blue-700 bg-blue-100 border-blue-300',
    label: 'Low',
    textOnly: 'text-blue-700',
    bgOnly: 'bg-blue-100'
  }
} as const;

export const TRIAGE_SESSION_STATUS_COLORS = {
  PREPARING: {
    tailwind: 'text-yellow-700 bg-yellow-100',
    label: 'Preparing'
  },
  ACTIVE: {
    tailwind: 'text-green-700 bg-green-100',
    label: 'Active'
  },
  COMPLETED: {
    tailwind: 'text-gray-700 bg-gray-100',
    label: 'Completed'
  },
  CANCELLED: {
    tailwind: 'text-red-700 bg-red-100',
    label: 'Cancelled'
  }
} as const;

export const REMEDIATION_STATUS_COLORS = {
  planned: {
    tailwind: 'text-blue-600 bg-blue-50',
    label: 'Planned'
  },
  in_progress: {
    tailwind: 'text-yellow-600 bg-yellow-50',
    label: 'In Progress'
  },
  completed: {
    tailwind: 'text-green-600 bg-green-50',
    label: 'Completed'
  },
  abandoned: {
    tailwind: 'text-gray-600 bg-gray-50',
    label: 'Abandoned'
  }
} as const;

// Helper function to get severity color
export function getSeverityColor(severity: string): typeof SEVERITY_COLORS[keyof typeof SEVERITY_COLORS] {
  const upperSeverity = severity.toUpperCase() as keyof typeof SEVERITY_COLORS;
  return SEVERITY_COLORS[upperSeverity] || SEVERITY_COLORS.UNKNOWN;
}

// Helper function to get status color
export function getStatusColor(status: string): typeof STATUS_COLORS[keyof typeof STATUS_COLORS] | null {
  const lowerStatus = status.toLowerCase() as keyof typeof STATUS_COLORS;
  return STATUS_COLORS[lowerStatus] || null;
}

// Helper function to get priority color
export function getPriorityColor(priority: string): typeof PRIORITY_COLORS[keyof typeof PRIORITY_COLORS] | null {
  const lowerPriority = priority.toLowerCase() as keyof typeof PRIORITY_COLORS;
  return PRIORITY_COLORS[lowerPriority] || null;
}

// Helper function to get triage session status color
export function getTriageSessionStatusColor(status: string): typeof TRIAGE_SESSION_STATUS_COLORS[keyof typeof TRIAGE_SESSION_STATUS_COLORS] | null {
  const upperStatus = status.toUpperCase() as keyof typeof TRIAGE_SESSION_STATUS_COLORS;
  return TRIAGE_SESSION_STATUS_COLORS[upperStatus] || null;
}

// Helper function to get remediation status color
export function getRemediationStatusColor(status: string): typeof REMEDIATION_STATUS_COLORS[keyof typeof REMEDIATION_STATUS_COLORS] | null {
  const lowerStatus = status.toLowerCase() as keyof typeof REMEDIATION_STATUS_COLORS;
  return REMEDIATION_STATUS_COLORS[lowerStatus] || null;
}