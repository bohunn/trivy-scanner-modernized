/**
 * Date parsing utilities
 */

/**
 * Safely parses a date string into a Date object
 * Returns undefined if the string is invalid or missing
 */
export function parseDate(dateStr: string | undefined): Date | undefined {
  if (!dateStr) return undefined;
  try {
    const date = new Date(dateStr);
    return isNaN(date.getTime()) ? undefined : date;
  } catch {
    return undefined;
  }
}
