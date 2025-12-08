/**
 * Docker registry URL validation
 */

// Pattern for validating registry/repo URLs
const SAFE_REGISTRY_PATTERN = /^[a-zA-Z0-9._\-/:@]+$/;

/**
 * Validates a Docker registry URL
 * @throws Error if registry URL contains unsafe characters
 */
export function validateRegistry(registry: string): string {
  if (!SAFE_REGISTRY_PATTERN.test(registry)) {
    throw new Error(`Invalid registry URL contains unsafe characters: ${registry}`);
  }
  return registry;
}
