/**
 * Path validation utilities for safe file system operations
 */

// Pattern for validating safe path/identifier strings (alphanumeric, dash, underscore, dot, slash)
const SAFE_PATH_PATTERN = /^[a-zA-Z0-9._\-/]+$/;

/**
 * Validates a file system path against safe characters
 * @throws Error if path contains unsafe characters
 */
export function validatePath(filePath: string): string {
  if (!SAFE_PATH_PATTERN.test(filePath)) {
    throw new Error(`Invalid path contains unsafe characters: ${filePath}`);
  }
  return filePath;
}

/**
 * Validates a binary path (allows 'trivy' or safe paths)
 * @throws Error if binary path is invalid
 */
export function validateBinaryPath(binaryPath: string): string {
  if (binaryPath === 'trivy' || SAFE_PATH_PATTERN.test(binaryPath)) {
    return binaryPath;
  }
  throw new Error(`Invalid binary path: ${binaryPath}`);
}
