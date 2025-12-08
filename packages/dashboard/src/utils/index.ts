import { type ClassValue, clsx } from 'clsx';
import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatDate(date: string | Date): string {
  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) return 'Invalid date';
  return format(parsedDate, 'MMM d, yyyy HH:mm');
}

export function formatDateOnly(date: string | Date): string {
  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) return 'Invalid date';
  return format(parsedDate, 'MMM d, yyyy');
}

export function formatRelativeTime(date: string | Date): string {
  const parsedDate = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(parsedDate)) return 'Invalid date';
  return formatDistanceToNow(parsedDate, { addSuffix: true });
}

export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'CRITICAL':
      return 'text-critical bg-critical/10 border-critical/20';
    case 'HIGH':
      return 'text-high bg-high/10 border-high/20';
    case 'MEDIUM':
      return 'text-medium bg-medium/10 border-medium/20';
    case 'LOW':
      return 'text-low bg-low/10 border-low/20';
    default:
      return 'text-unknown bg-unknown/10 border-unknown/20';
  }
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'open':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'triaged':
      return 'text-purple-700 bg-purple-50 border-purple-200';
    case 'resolved':
      return 'text-green-700 bg-green-50 border-green-200';
    case 'false_positive':
      return 'text-blue-700 bg-blue-50 border-blue-200';
    case 'accepted_risk':
      return 'text-yellow-700 bg-yellow-50 border-yellow-200';
    default:
      return 'text-gray-700 bg-gray-50 border-gray-200';
  }
}

export function formatStatus(status: string): string {
  switch (status) {
    case 'false_positive':
      return 'False Positive';
    case 'accepted_risk':
      return 'Accepted Risk';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
}

export function pluralize(count: number, singular: string, plural?: string): string {
  if (count === 1) return `${count} ${singular}`;
  return `${count} ${plural || singular + 's'}`;
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

export function getVulnerabilityAge(firstDetected: string | Date): number {
  const parsedDate = typeof firstDetected === 'string' ? parseISO(firstDetected) : firstDetected;
  if (!isValid(parsedDate)) return 0;
  const now = new Date();
  const diffMs = now.getTime() - parsedDate.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function getAgeBadgeInfo(days: number): {
  label: string;
  color: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
} {
  if (days >= 90) {
    return {
      label: `${days}d old`,
      color: 'bg-red-100 text-red-800 border-red-300',
      severity: 'critical',
    };
  } else if (days >= 60) {
    return {
      label: `${days}d old`,
      color: 'bg-orange-100 text-orange-800 border-orange-300',
      severity: 'high',
    };
  } else if (days >= 30) {
    return {
      label: `${days}d old`,
      color: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      severity: 'medium',
    };
  } else if (days >= 7) {
    return {
      label: `${days}d old`,
      color: 'bg-blue-100 text-blue-800 border-blue-300',
      severity: 'low',
    };
  }
  return { label: 'New', color: 'bg-green-100 text-green-800 border-green-300', severity: 'low' };
}
