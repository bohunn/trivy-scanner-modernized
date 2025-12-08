/**
 * Kubernetes namespace validation
 */

// Kubernetes namespace names must be DNS-1123 labels
const NAMESPACE_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const MAX_NAMESPACE_LENGTH = 63;

/**
 * Validates a Kubernetes namespace name
 * Must be DNS-1123 compliant: lowercase alphanumeric with hyphens, max 63 chars
 * @throws Error if namespace is invalid
 */
export function validateNamespace(namespace: string): string {
  if (!NAMESPACE_PATTERN.test(namespace) || namespace.length > MAX_NAMESPACE_LENGTH) {
    throw new Error(`Invalid namespace name: ${namespace}`);
  }
  return namespace;
}
